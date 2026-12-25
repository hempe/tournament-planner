<?php

declare(strict_types=1);

namespace TP\Controllers\Api;

use TP\Api\Dto\ApiDate;
use TP\Api\Dto\BirdiePoolRequest;
use TP\Api\Dto\CartRequest;
use TP\Api\Dto\ClubFilesDto;
use TP\Api\Dto\CommentRequest;
use TP\Api\Dto\EventDetailDto;
use TP\Api\Dto\EventSummaryDto;
use TP\Api\Dto\GuestNameDto;
use TP\Api\Dto\GuestRegistrationRequest;
use TP\Api\Dto\MyRegistrationDto;
use TP\Api\Dto\ParticipantDto;
use TP\Api\Dto\PublicEventDto;
use TP\Api\Dto\RegisterRequest;
use TP\Api\Dto\RegistrationState;
use TP\Api\Dto\SocialEventSummaryDto;
use TP\Core\Attributes\Body;
use TP\Core\Attributes\Delete;
use TP\Core\Attributes\Feature;
use TP\Core\Attributes\Get;
use TP\Core\Attributes\Middleware;
use TP\Core\Attributes\Patch;
use TP\Core\Attributes\Post;
use TP\Core\Attributes\Put;
use TP\Core\Attributes\Returns;
use TP\Core\Attributes\RoutePrefix;
use TP\Core\Flavor;
use TP\Core\HttpStatus;
use TP\Core\RateLimiter;
use TP\Core\Request;
use TP\Core\Response;
use TP\Core\ValidationRule;
use TP\Middleware\AuthMiddleware;
use TP\Middleware\CsrfMiddleware;
use TP\Models\DB;
use TP\Models\EventRegistration;
use TP\Models\User;
use TP\Services\CartRules;
use TP\Services\ClubFiles;
use TP\Services\RulesFiles;

#[RoutePrefix('/api/events')]
#[Middleware(CsrfMiddleware::class)]
final class EventsController
{
    #[Get('/{id}')]
    #[Middleware(AuthMiddleware::class)]
    #[Returns(EventDetailDto::class)]
    public function show(Request $request, array $params): Response
    {
        $eventId = (int) $params['id'];
        $detail = $this->detail($eventId, (int) User::id());

        return $detail === null
            ? Response::apiError('events.not_found', HttpStatus::NOT_FOUND)
            : Response::json($detail);
    }

    /**
     * El Faro: start list / results PDFs the club has published for the tournament's day (404 for other flavours).
     * Public like the club's calendar: guests see them on the guest registration page.
     */
    #[Get('/{id}/club-files')]
    #[Returns(ClubFilesDto::class)]
    public function clubFiles(Request $request, array $params): Response
    {
        $files = $this->clubFilesOf((int) $params['id']);
        if ($files === null) {
            return Response::apiError('events.not_found', HttpStatus::NOT_FOUND);
        }

        return Response::json(new ClubFilesDto($files['startlist'] !== null, $files['results'] !== null));
    }

    /**
     * The PDF itself, passed through from the club site with "inline" (the club sends it as a forced download, which
     * the installed app's in-app browser shows as a blank page). Opened as a link, not by the app's API client: when
     * the club site doesn't deliver, the member lands on the club's tournament calendar instead of an error.
     * Public: the in-app browser layer of the installed app opens it without the app's login cookie, and the PDFs are
     * public on the club site anyway.
     */
    #[Get('/{id}/club-files/{kind}')]
    public function clubFile(Request $request, array $params): Response
    {
        $kind = (string) $params['kind'];
        $files = $this->clubFilesOf((int) $params['id']);
        if ($files === null || !array_key_exists($kind, ClubFiles::KINDS)) {
            return Response::apiError('events.not_found', HttpStatus::NOT_FOUND);
        }
        $pdf = $files[$kind] === null ? null : ClubFiles::pdf($files[$kind]);
        if ($pdf === null) {
            return Response::redirect(Flavor::resultsUrl() ?? '/', HttpStatus::FOUND);
        }

        return Response::ok($pdf, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="' . ClubFiles::KINDS[$kind] . '-' . $files['date'] . '.pdf"',
            'Cache-Control' => 'private, max-age=600',
        ]);
    }

    /** @return array{startlist: ?string, results: ?string, date: string}|null null: no such tournament or no club table */
    private function clubFilesOf(int $eventId): ?array
    {
        $event = ClubFiles::enabled() ? DB::$events->get($eventId, (int) User::id()) : null;

        return $event === null ? null : ClubFiles::forDate($event->date) + ['date' => $event->date];
    }

    /** The tournament's rules PDF, shown in the browser ("inline"). Public: guests read it too. */
    #[Get('/{id}/rules')]
    public function rules(Request $request, array $params): Response
    {
        $eventId = (int) $params['id'];
        $event = DB::$events->get($eventId, 0);
        if ($event === null || !RulesFiles::exists($eventId)) {
            return Response::apiError('events.rules_none', HttpStatus::NOT_FOUND);
        }

        return Response::ok((string) file_get_contents(RulesFiles::path($eventId)), [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="spielregeln-' . $event->date . '.pdf"',
            // Replaced files must show at once
            'Cache-Control' => 'no-cache',
        ]);
    }

    #[Post('/{id}/registrations')]
    #[Middleware(AuthMiddleware::class)]
    #[Body(RegisterRequest::class)]
    #[Returns(EventDetailDto::class)]
    public function register(Request $request, array $params): Response
    {
        $eventId = (int) $params['id'];
        $userId = (int) User::id();

        if (DB::$events->get($eventId, $userId) === null) {
            return Response::apiError('events.not_found', HttpStatus::NOT_FOUND);
        }
        if (DB::$events->isLocked($eventId)) {
            return Response::apiError('events.locked_message', HttpStatus::CONFLICT);
        }

        // Without a free cart the member is registered without one (the response shows it)
        DB::$events->register($eventId, $userId, $request->getString('comment'), $request->getBool('cart'), self::birdiePool($request));

        return Response::json($this->detail($eventId, $userId));
    }

    /** Join or leave the birdie pool while the tournament is not locked (El Faro). */
    #[Feature('birdiePool')]
    #[Put('/{id}/registrations/me/birdie-pool')]
    #[Middleware(AuthMiddleware::class)]
    #[Body(BirdiePoolRequest::class)]
    #[Returns(EventDetailDto::class)]
    public function setBirdiePool(Request $request, array $params): Response
    {
        $eventId = (int) $params['id'];
        $userId = (int) User::id();

        $event = DB::$events->get($eventId, $userId);
        if ($event === null) {
            return Response::apiError('events.not_found', HttpStatus::NOT_FOUND);
        }
        if ($event->isLocked) {
            return Response::apiError('events.locked_message', HttpStatus::CONFLICT);
        }
        if ($this->myRegistration($eventId, $userId) === null) {
            return Response::apiError('auth.not_registered', HttpStatus::NOT_FOUND);
        }
        if ($event->birdiePar === null) {
            return Response::apiError('events.no_birdie_pool', HttpStatus::CONFLICT);
        }
        DB::$events->setBirdiePool($eventId, $userId, $request->getBool('birdiePool'));

        return Response::json($this->detail($eventId, $userId));
    }

    /** The request's `birdiePool` – always false in flavours without the birdie pool. */
    public static function birdiePool(Request $request): bool
    {
        return Flavor::enabled('birdiePool') && $request->getBool('birdiePool');
    }

    /** Take or give back a cart while the tournament is not locked. */
    #[Put('/{id}/registrations/me/cart')]
    #[Middleware(AuthMiddleware::class)]
    #[Body(CartRequest::class)]
    #[Returns(EventDetailDto::class)]
    public function setCart(Request $request, array $params): Response
    {
        $eventId = (int) $params['id'];
        $userId = (int) User::id();

        $event = DB::$events->get($eventId, $userId);
        if ($event === null) {
            return Response::apiError('events.not_found', HttpStatus::NOT_FOUND);
        }
        if ($event->isLocked) {
            return Response::apiError('events.locked_message', HttpStatus::CONFLICT);
        }
        if ($this->myRegistration($eventId, $userId) === null) {
            return Response::apiError('auth.not_registered', HttpStatus::NOT_FOUND);
        }
        $error = CartRules::take($event, $userId, $request->getBool('cart'));
        if ($error !== null) {
            return $error;
        }

        return Response::json($this->detail($eventId, $userId));
    }

    #[Patch('/{id}/registrations/me')]
    #[Middleware(AuthMiddleware::class)]
    #[Body(CommentRequest::class)]
    #[Returns(EventDetailDto::class)]
    public function updateComment(Request $request, array $params): Response
    {
        $eventId = (int) $params['id'];
        $userId = (int) User::id();

        if (DB::$events->get($eventId, $userId) === null) {
            return Response::apiError('events.not_found', HttpStatus::NOT_FOUND);
        }
        if (DB::$events->isLocked($eventId)) {
            return Response::apiError('events.locked_message', HttpStatus::CONFLICT);
        }
        if ($this->myRegistration($eventId, $userId) === null) {
            return Response::apiError('auth.not_registered', HttpStatus::NOT_FOUND);
        }

        DB::$events->updateRegistrationComment($eventId, $userId, $request->getString('comment'));

        return Response::json($this->detail($eventId, $userId));
    }

    #[Delete('/{id}/registrations/me')]
    #[Middleware(AuthMiddleware::class)]
    #[Returns(EventDetailDto::class)]
    public function unregister(Request $request, array $params): Response
    {
        $eventId = (int) $params['id'];
        $userId = (int) User::id();

        if (DB::$events->get($eventId, $userId) === null) {
            return Response::apiError('events.not_found', HttpStatus::NOT_FOUND);
        }
        if (DB::$events->isLocked($eventId)) {
            return Response::apiError('events.locked_message', HttpStatus::CONFLICT);
        }

        DB::$events->unregister($eventId, $userId);

        return Response::json($this->detail($eventId, $userId));
    }

    #[Feature('guests')]
    #[Get('/{id}/guest-info')]
    #[Returns(PublicEventDto::class)]
    public function guestInfo(Request $request, array $params): Response
    {
        $event = DB::$events->get((int) $params['id'], 0);

        return $event === null
            ? Response::apiError('events.not_found', HttpStatus::NOT_FOUND)
            : Response::json(PublicEventDto::fromEvent($event));
    }

    #[Feature('guests')]
    #[Post('/{id}/guests')]
    #[Body(GuestRegistrationRequest::class)]
    public function addGuest(Request $request, array $params): Response
    {
        $eventId = (int) $params['id'];

        if (DB::$events->get($eventId, 0) === null) {
            return Response::apiError('events.not_found', HttpStatus::NOT_FOUND);
        }

        // Honeypot: bots fill the hidden field. Pretend it worked, store nothing.
        if ($request->getString('website') !== '') {
            return Response::noContent();
        }

        $isAdmin = User::admin();
        // Locked events (manual lock, date or deadline passed) only accept guests from admins
        if (!$isAdmin && DB::$events->isLocked($eventId)) {
            return Response::apiError('events.locked_message', HttpStatus::CONFLICT);
        }

        $validation = $request->validate([
            new ValidationRule('male', ['required', 'boolean']),
            new ValidationRule('firstName', ['required', 'string', 'max' => 255]),
            new ValidationRule('lastName', ['required', 'string', 'max' => 255]),
            new ValidationRule('email', $this->emailRules($isAdmin, $request)),
            new ValidationRule('handicap', $isAdmin ? ['string'] : ['required', 'string']),
            new ValidationRule('comment', ['string', 'max' => 2048]),
        ]);
        if (!$validation->isValid) {
            return Response::apiError('validation.failed', HttpStatus::UNPROCESSABLE_ENTITY, $validation->fieldErrors());
        }

        if (!$isAdmin && !RateLimiter::fromEnvironment()->hit('guest:' . $request->clientIp(), 10, 3600)) {
            return Response::apiError('errors.too_many_requests', HttpStatus::TOO_MANY_REQUESTS);
        }

        $handicap = $request->getString('handicap');
        DB::$guests->add(
            $eventId,
            $request->getBool('male'),
            $request->getString('firstName'),
            $request->getString('lastName'),
            $request->getString('email') ?: null,
            $handicap !== '' ? (float) $handicap : null,
            $request->getString('comment') ?: null,
            self::birdiePool($request) && DB::$events->get($eventId, 0)?->birdiePar !== null,
        );

        return Response::noContent();
    }

    /** Admins may leave the email blank; everyone else must give a valid one. */
    private function emailRules(bool $isAdmin, Request $request): array
    {
        if ($isAdmin) {
            return $request->getString('email') === '' ? ['string'] : ['email', 'max' => 255];
        }
        return ['required', 'email', 'max' => 255];
    }

    private function myRegistration(int $eventId, int $userId): ?EventRegistration
    {
        foreach (DB::$events->registrations($eventId) as $registration) {
            if ($registration->userId === $userId) {
                return $registration;
            }
        }
        return null;
    }

    private function detail(int $eventId, int $userId): ?EventDetailDto
    {
        $event = DB::$events->get($eventId, $userId);
        if ($event === null) {
            return null;
        }

        $registrations = DB::$events->registrations($eventId);
        // registrations() lists the waitlist in promotion order, so the own place is a running count
        $mine = null;
        $waitlistPlace = 0;
        foreach ($registrations as $registration) {
            if (RegistrationState::fromDb($registration->state) === RegistrationState::Waitlist) {
                $waitlistPlace++;
            }
            if ($registration->userId === $userId) {
                $mine = MyRegistrationDto::fromRegistration($registration, $waitlistPlace);
                break;
            }
        }
        $social = DB::$socialEvents->getForTournament($eventId);
        $withComments = User::canReadComments();

        return new EventDetailDto(
            EventSummaryDto::fromEvent($event),
            $event->description,
            $event->priceMembers,
            $event->priceGuests,
            ApiDate::dateTime($event->registrationClose),
            $mine,
            array_map(fn($r) => ParticipantDto::fromRegistration($r, $withComments), $registrations),
            array_map(fn($g) => GuestNameDto::fromGuest($g, $withComments), DB::$guests->allForEvent($eventId)),
            $social === null ? null : SocialEventSummaryDto::fromSocialEvent($social),
            $event->startTime,
            $event->location,
            $event->handicapRelevant,
        );
    }
}
