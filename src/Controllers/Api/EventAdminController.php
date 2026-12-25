<?php

declare(strict_types=1);

namespace TP\Controllers\Api;

use DateTime;
use Exception;
use TP\Api\Dto\AdminGuestDto;
use TP\Api\Dto\AdminRegistrationDto;
use TP\Api\Dto\ApiDate;
use TP\Api\Dto\BirdiePoolRequest;
use TP\Api\Dto\CartRequest;
use TP\Api\Dto\BulkCreateRequest;
use TP\Api\Dto\BulkDescriptionRequest;
use TP\Api\Dto\BulkDetailsRequest;
use TP\Api\Dto\BulkEventDto;
use TP\Api\Dto\BulkPreviewDto;
use TP\Api\Dto\BulkRequest;
use TP\Api\Dto\BulkResultDto;
use TP\Api\Dto\CommentRequest;
use TP\Api\Dto\EventAdminDto;
use TP\Api\Dto\EventRequest;
use TP\Api\Dto\EventSummaryDto;
use TP\Api\Dto\EventUpdateRequest;
use TP\Api\Dto\GuestRegistrationRequest;
use TP\Api\Dto\RegisterRequest;
use TP\Api\Dto\SocialEventSummaryDto;
use TP\Api\Dto\UserOptionDto;
use TP\Core\Attributes\Body;
use TP\Core\Attributes\Delete;
use TP\Core\Attributes\Feature;
use TP\Core\Attributes\Get;
use TP\Core\Attributes\Middleware;
use TP\Core\Attributes\Patch;
use TP\Core\Attributes\Post;
use TP\Core\Attributes\Put;
use TP\Core\Attributes\RawResponse;
use TP\Core\Attributes\Returns;
use TP\Core\Attributes\RoutePrefix;
use TP\Core\HttpStatus;
use TP\Core\Request;
use TP\Core\Response;
use TP\Core\ValidationRule;
use TP\Core\Flavor;
use TP\Core\Validator;
use TP\Middleware\AdminMiddleware;
use TP\Middleware\CsrfMiddleware;
use TP\Models\DB;
use TP\Models\Event;
use TP\Models\User;
use TP\Services\CartRules;
use TP\Services\RulesFiles;
use TP\Services\EventExport;
use TP\Services\RecurringEvents;

#[RoutePrefix('/api/events')]
#[Middleware(CsrfMiddleware::class)]
#[Middleware(AdminMiddleware::class)]
final class EventAdminController
{
    private const TIME_PATTERN = '/^([01]\d|2[0-3]):[0-5]\d$/';

    #[Get('')]
    #[Returns(EventSummaryDto::class, list: true)]
    public function index(Request $request): Response
    {
        // The linked dinner per tournament, so the list can link to it (C7)
        $dinners = [];
        if (Flavor::enabled('socialEvents')) {
            foreach (DB::$socialEvents->all() as $social) {
                if ($social->tournamentId !== null) {
                    $dinners[$social->tournamentId] = $social->id;
                }
            }
        }
        return Response::json(array_map(
            fn(Event $event) => EventSummaryDto::fromEvent($event, $dinners[$event->id] ?? null),
            DB::$events->all(),
        ));
    }

    #[Post('')]
    #[Body(EventRequest::class)]
    #[Returns(EventAdminDto::class)]
    public function create(Request $request): Response
    {
        $errors = $this->validateEvent($request, true);
        [$carts, $cartError] = CartRules::limitFromRequest($request, 0);
        if ($cartError !== null) {
            $errors['carts'] = $cartError;
        }
        if ($errors !== []) {
            return $this->invalid($errors);
        }

        $eventId = DB::$events->add(
            $request->getString('name'),
            (new DateTime($request->getString('date')))->format('Y-m-d'),
            $request->getInt('capacity'),
            false,
            $request->getBool('mixed'),
            $this->nullable($request, 'description'),
            $this->nullable($request, 'priceMembers'),
            $this->nullable($request, 'priceGuests'),
            self::dateTime($request->getString('registrationClose')),
        );
        DB::$events->setCarts($eventId, $carts);
        $this->saveFacts($eventId, $request);
        $this->saveBirdiePar($eventId, $request);
        DB::$events->setPhotosUrl($eventId, self::text($request->getString('photosUrl'), 500));

        return Response::json($this->detail($eventId));
    }

    /** Admin tournament list: set the description of the selected tournaments at once. */
    #[Feature('description')]
    #[Put('/description')]
    #[Body(BulkDescriptionRequest::class)]
    #[Returns(EventSummaryDto::class, list: true)]
    public function setDescriptions(Request $request): Response
    {
        [$ids, $error] = $this->selectedEventIds($request);
        if ($error !== null) {
            return $error;
        }

        $description = trim($request->getString('description'));
        DB::$events->setDescriptions($ids, $description === '' ? null : $description);

        return $this->summaryList();
    }

    /**
     * Admin tournament list "Ändern": one detail of the selected tournaments at once – description, start, course
     * (text, empty = remove) or "Vorgabewirksam" (yes/no). All or nothing.
     */
    #[Put('/details')]
    #[Body(BulkDetailsRequest::class)]
    #[Returns(EventSummaryDto::class, list: true)]
    public function setDetails(Request $request): Response
    {
        [$ids, $error] = $this->selectedEventIds($request);
        if ($error !== null) {
            return $error;
        }

        // field => [column, feature switch, max length (null = yes/no)]
        $fields = [
            'description' => ['description', 'description', null],
            'startTime' => ['start_time', 'eventFacts', 100],
            'location' => ['location', 'eventFacts', 255],
            'handicapRelevant' => ['handicap_relevant', 'eventFacts', null],
        ];
        $field = $request->getString('field');
        if (!isset($fields[$field]) || !Flavor::enabled($fields[$field][1])) {
            return $this->invalid(['field' => ['key' => 'validation.required', 'params' => ['field' => 'field']]]);
        }
        [$column, , $max] = $fields[$field];

        if ($field === 'handicapRelevant') {
            // Input arrives sanitised as strings (false = "", true = "1"): require the key, read it with getBool()
            if (!$request->has('flag')) {
                return $this->invalid(['flag' => ['key' => 'validation.required', 'params' => ['field' => 'flag']]]);
            }
            DB::$events->setDetail($ids, $column, $request->getBool('flag') ? 1 : 0);
        } else {
            $value = trim($request->getString('value'));
            if ($max !== null && mb_strlen($value) > $max) {
                return $this->invalid(['value' => ['key' => 'validation.max', 'params' => ['max' => $max]]]);
            }
            DB::$events->setDetail($ids, $column, $value === '' ? null : $value);
        }

        return $this->summaryList();
    }

    /**
     * The selected tournament ids of a bulk request, or a 422 (none, not numeric, or one unknown: all or nothing).
     *
     * @return array{0: int[], 1: ?Response}
     */
    private function selectedEventIds(Request $request): array
    {
        $raw = $request->get('eventIds');
        $numeric = is_array($raw) ? array_filter($raw, 'is_numeric') : [];
        $ids = array_values(array_unique(array_map('intval', $numeric)));
        if ($ids === [] || count($numeric) !== count($raw)) {
            return [[], $this->invalid(['eventIds' => ['key' => 'validation.required', 'params' => ['field' => 'eventIds']]])];
        }
        if (DB::$events->countExisting($ids) !== count($ids)) {
            return [[], $this->invalid(['eventIds' => ['key' => 'events.not_found']])];
        }
        return [$ids, null];
    }

    /** The whole admin list after a bulk change (same shape as GET /api/events). */
    private function summaryList(): Response
    {
        // The linked dinner per tournament, so the list can link to it (C7)
        $dinners = [];
        if (Flavor::enabled('socialEvents')) {
            foreach (DB::$socialEvents->all() as $social) {
                if ($social->tournamentId !== null) {
                    $dinners[$social->tournamentId] = $social->id;
                }
            }
        }
        return Response::json(array_map(
            fn(Event $event) => EventSummaryDto::fromEvent($event, $dinners[$event->id] ?? null),
            DB::$events->all(),
        ));
    }

    #[Get('/{id}/admin')]
    #[Returns(EventAdminDto::class)]
    public function show(Request $request, array $params): Response
    {
        return $this->withEvent($params, fn(int $id) => Response::json($this->detail($id)));
    }

    #[Put('/{id}')]
    #[Body(EventUpdateRequest::class)]
    #[Returns(EventAdminDto::class)]
    public function update(Request $request, array $params): Response
    {
        return $this->withEvent($params, function (int $id) use ($request) {
            $errors = $this->validateEvent($request, false);
            $taken = DB::$events->get($id, (int) User::id())->cartsTaken;
            [$carts, $cartError] = CartRules::limitFromRequest($request, $taken);
            if ($cartError !== null) {
                $errors['carts'] = $cartError;
            }
            if ($errors !== []) {
                return $this->invalid($errors);
            }

            DB::$events->update(
                $id,
                $request->getString('name'),
                $request->getInt('capacity'),
                $request->getBool('mixed'),
                $this->nullable($request, 'description'),
                $this->nullable($request, 'priceMembers'),
                $this->nullable($request, 'priceGuests'),
                self::dateTime($request->getString('registrationClose')),
            );
            DB::$events->setCarts($id, $carts);
            $this->saveFacts($id, $request);
            $this->saveBirdiePar($id, $request);
            DB::$events->setPhotosUrl($id, self::text($request->getString('photosUrl'), 500));

            return Response::json($this->detail($id));
        });
    }

    #[Delete('/{id}')]
    public function delete(Request $request, array $params): Response
    {
        return $this->withEvent($params, function (int $id) {
            DB::$events->delete($id);
            RulesFiles::delete($id);
            return Response::noContent();
        });
    }

    /**
     * Upload (or replace) the tournament's rules PDF: multipart field `file`, a PDF of at most RulesFiles::maxMb() MB.
     * Sent as form data, not JSON – the generated client has no body for it.
     */
    #[Post('/{id}/rules')]
    #[Returns(EventAdminDto::class)]
    public function uploadRules(Request $request, array $params): Response
    {
        return $this->withEvent($params, function (int $id) use ($request) {
            $error = RulesFiles::store($id, $request->getFile('file'));
            if ($error !== null) {
                return $this->invalid(['file' => ['key' => $error, 'params' => ['max' => RulesFiles::maxMb()]]]);
            }
            return Response::json($this->detail($id));
        });
    }

    #[Delete('/{id}/rules')]
    #[Returns(EventAdminDto::class)]
    public function deleteRules(Request $request, array $params): Response
    {
        return $this->withEvent($params, function (int $id) {
            RulesFiles::delete($id);
            return Response::json($this->detail($id));
        });
    }

    #[Put('/{id}/lock')]
    #[Returns(EventAdminDto::class)]
    public function lock(Request $request, array $params): Response
    {
        return $this->withEvent($params, function (int $id) {
            DB::$events->lock($id);
            return Response::json($this->detail($id));
        });
    }

    #[Delete('/{id}/lock')]
    #[Returns(EventAdminDto::class)]
    public function unlock(Request $request, array $params): Response
    {
        return $this->withEvent($params, function (int $id) {
            DB::$events->unlock($id);
            return Response::json($this->detail($id));
        });
    }

    #[Get('/{id}/export')]
    #[RawResponse]
    public function export(Request $request, array $params): Response
    {
        $event = DB::$events->get((int) $params['id'], (int) User::id());

        return $event === null
            ? Response::apiError('events.not_found', HttpStatus::NOT_FOUND)
            : EventExport::csvResponse($event);
    }

    /**
     * Admins add, change and remove registrations also when the tournament is locked (manually, by deadline or on the
     * day): "Anmeldung geschlossen – bitte anrufen" sends members to exactly them. Members stay blocked.
     */
    #[Post('/{id}/registrations/{userId}')]
    #[Body(RegisterRequest::class)]
    #[Returns(EventAdminDto::class)]
    public function register(Request $request, array $params): Response
    {
        return $this->withEvent($params, function (int $id) use ($request, $params) {
            $userId = (int) $params['userId'];
            if (DB::$users->get($userId) === null) {
                return Response::apiError('users.not_found', HttpStatus::NOT_FOUND);
            }

            DB::$events->register($id, $userId, $request->getString('comment'), $request->getBool('cart'), EventsController::birdiePool($request));

            return Response::json($this->detail($id));
        });
    }

    /** Admins put a member into the birdie pool or take them out, also when locked. */
    #[Feature('birdiePool')]
    #[Put('/{id}/registrations/{userId}/birdie-pool')]
    #[Body(BirdiePoolRequest::class)]
    #[Returns(EventAdminDto::class)]
    public function setBirdiePool(Request $request, array $params): Response
    {
        return $this->withEvent($params, function (int $id) use ($request, $params) {
            $userId = (int) $params['userId'];
            if (!$this->isRegistered($id, $userId)) {
                return Response::apiError('auth.not_registered', HttpStatus::NOT_FOUND);
            }
            DB::$events->setBirdiePool($id, $userId, $request->getBool('birdiePool'));

            return Response::json($this->detail($id));
        });
    }

    /** Admins put a guest into the birdie pool or take them out. */
    #[Feature('birdiePool')]
    #[Put('/{id}/guests/{guestId}/birdie-pool')]
    #[Body(BirdiePoolRequest::class)]
    #[Returns(EventAdminDto::class)]
    public function setGuestBirdiePool(Request $request, array $params): Response
    {
        return $this->withGuest($params, function (int $id, int $guestId) use ($request) {
            DB::$guests->setBirdiePool($guestId, $request->getBool('birdiePool'));

            return Response::json($this->detail($id));
        });
    }

    /** Admins give or take back a cart, also when locked (the limit still applies). */
    #[Put('/{id}/registrations/{userId}/cart')]
    #[Body(CartRequest::class)]
    #[Returns(EventAdminDto::class)]
    public function setCart(Request $request, array $params): Response
    {
        return $this->withEvent($params, function (int $id) use ($request, $params) {
            $userId = (int) $params['userId'];
            if (!$this->isRegistered($id, $userId)) {
                return Response::apiError('auth.not_registered', HttpStatus::NOT_FOUND);
            }
            $error = CartRules::take(DB::$events->get($id, (int) User::id()), $userId, $request->getBool('cart'));
            if ($error !== null) {
                return $error;
            }

            return Response::json($this->detail($id));
        });
    }

    #[Patch('/{id}/registrations/{userId}')]
    #[Body(CommentRequest::class)]
    #[Returns(EventAdminDto::class)]
    public function updateComment(Request $request, array $params): Response
    {
        return $this->withEvent($params, function (int $id) use ($request, $params) {
            $userId = (int) $params['userId'];
            if (!$this->isRegistered($id, $userId)) {
                return Response::apiError('auth.not_registered', HttpStatus::NOT_FOUND);
            }

            DB::$events->updateRegistrationComment($id, $userId, $request->getString('comment'));

            return Response::json($this->detail($id));
        });
    }

    #[Delete('/{id}/registrations/{userId}')]
    #[Returns(EventAdminDto::class)]
    public function unregister(Request $request, array $params): Response
    {
        return $this->withEvent($params, function (int $id) use ($params) {

            DB::$events->unregister($id, (int) $params['userId']);

            return Response::json($this->detail($id));
        });
    }

    #[Feature('guests')]
    #[Get('/{id}/guests/{guestId}')]
    #[Returns(AdminGuestDto::class)]
    public function showGuest(Request $request, array $params): Response
    {
        return $this->withGuest($params, fn(int $id, int $guestId) => Response::json(
            AdminGuestDto::fromGuest(DB::$guests->get($guestId))
        ));
    }

    #[Feature('guests')]
    #[Put('/{id}/guests/{guestId}')]
    #[Body(GuestRegistrationRequest::class)]
    #[Returns(AdminGuestDto::class)]
    public function updateGuest(Request $request, array $params): Response
    {
        return $this->withGuest($params, function (int $id, int $guestId) use ($request) {
            $errors = [];
            if (!$request->has('male')) {
                $errors['male'] = ['key' => 'validation.required'];
            }
            $validation = $request->validate([
                new ValidationRule('firstName', ['required', 'string', 'max' => 255]),
                new ValidationRule('lastName', ['required', 'string', 'max' => 255]),
                new ValidationRule(
                    'email',
                    $request->getString('email') === '' ? ['string'] : ['email', 'max' => 255]
                ),
                new ValidationRule('handicap', ['string']),
                new ValidationRule('comment', ['string', 'max' => 2048]),
            ]);
            if (!$validation->isValid || $errors !== []) {
                return $this->invalid($errors + $validation->fieldErrors());
            }

            $handicap = $request->getString('handicap');
            DB::$guests->update(
                $guestId,
                $request->getBool('male'),
                $request->getString('firstName'),
                $request->getString('lastName'),
                $request->getString('email') ?: null,
                $handicap !== '' ? (float) $handicap : null,
                $request->getString('comment') ?: null,
            );

            return Response::json(AdminGuestDto::fromGuest(DB::$guests->get($guestId)));
        });
    }

    #[Feature('guests')]
    #[Delete('/{id}/guests/{guestId}')]
    public function deleteGuest(Request $request, array $params): Response
    {
        return $this->withGuest($params, function (int $id, int $guestId) {
            DB::$guests->delete($guestId);
            return Response::noContent();
        });
    }

    #[Post('/bulk/preview')]
    #[Body(BulkRequest::class)]
    #[Returns(BulkPreviewDto::class)]
    public function bulkPreview(Request $request): Response
    {
        $rules = [
            new ValidationRule('startDate', ['required', 'date']),
            new ValidationRule('endDate', ['required', 'date']),
            new ValidationRule('dayOfWeek', ['required', 'integer', 'min' => 0, 'max' => 6]),
            new ValidationRule('name', ['required', 'string', 'max' => 255]),
            new ValidationRule('capacity', ['required', 'integer', 'min' => 1]),
        ];
        $closeDays = $request->getString('registrationCloseDays');
        if ($closeDays !== '') {
            $rules[] = new ValidationRule('registrationCloseDays', ['integer', 'min' => 1, 'max' => 7]);
        }
        $validation = $request->validate($rules);
        $errors = $validation->fieldErrors();

        $closeTime = $request->getString('registrationCloseTime');
        if ($closeTime !== '' && preg_match(self::TIME_PATTERN, $closeTime) !== 1) {
            $errors['registrationCloseTime'] = ['key' => 'validation.date'];
        }
        if ($errors !== []) {
            return $this->invalid($errors);
        }

        $events = RecurringEvents::plan(
            $request->getString('startDate'),
            $request->getString('endDate'),
            $request->getInt('dayOfWeek'),
            $request->getString('name'),
            $request->getInt('capacity'),
            $request->getBool('mixed'),
            $this->nullable($request, 'description'),
            $this->nullable($request, 'priceMembers'),
            $this->nullable($request, 'priceGuests'),
            $closeDays !== '' ? (int) $closeDays : null,
            $closeTime !== '' ? $closeTime : null,
            $this->nullable($request, 'startTime'),
            $this->nullable($request, 'location'),
            $request->getBool('handicapRelevant', true),
        );

        // Birdie pool: the holes continue the rhythm from the last pool tournament before the first date
        $withBirdie = Flavor::enabled('birdiePool') && $request->getBool('birdiePool');
        $par = $withBirdie && $events !== [] ? DB::$events->lastBirdieParBefore($events[0]->date) : null;
        $pars = [];
        foreach ($events as $i => $e) {
            $par = $withBirdie ? self::nextBirdiePar($par) : null;
            $pars[$i] = $par;
        }

        return Response::json(new BulkPreviewDto(array_map(
            fn(BulkEventDto $e, int $i) => new BulkEventDto(
                $e->name,
                $e->date,
                $e->capacity,
                $e->mixed,
                $e->description,
                $e->priceMembers,
                $e->priceGuests,
                ApiDate::dateTime($e->registrationClose),
                $e->startTime,
                $e->location,
                $e->handicapRelevant,
                $pars[$i],
            ),
            $events,
            array_keys($events),
        )));
    }

    #[Post('/bulk')]
    #[Body(BulkCreateRequest::class)]
    #[Returns(BulkResultDto::class)]
    public function bulkCreate(Request $request): Response
    {
        $items = $request->getArray('events');
        if ($items === []) {
            return $this->invalid(['events' => ['key' => 'validation.required']]);
        }

        $validator = new Validator();
        $errors = [];
        foreach (array_values($items) as $i => $item) {
            $item = is_array($item) ? $item : [];
            $result = $validator->validate($item, [
                new ValidationRule('name', ['required', 'string', 'max' => 255]),
                new ValidationRule('date', ['required', 'date']),
                new ValidationRule('capacity', ['required', 'integer', 'min' => 1]),
            ]);
            foreach ($result->fieldErrors() as $field => $error) {
                $errors["events.{$i}.{$field}"] = $error;
            }
            if (self::dateTime((string) ($item['registrationClose'] ?? '')) === false) {
                $errors["events.{$i}.registrationClose"] = ['key' => 'validation.date'];
            }
        }
        if ($errors !== []) {
            return $this->invalid($errors);
        }

        $created = 0;
        foreach ($items as $item) {
            try {
                // Bulk-created events start locked, like the legacy bulk store
                $eventId = DB::$events->add(
                    (string) $item['name'],
                    (new DateTime((string) $item['date']))->format('Y-m-d'),
                    (int) $item['capacity'],
                    true,
                    in_array(strtolower((string) ($item['mixed'] ?? '')), ['1', 'true', 'on', 'yes'], true),
                    ($item['description'] ?? '') !== '' ? (string) $item['description'] : null,
                    ($item['priceMembers'] ?? '') !== '' ? (string) $item['priceMembers'] : null,
                    ($item['priceGuests'] ?? '') !== '' ? (string) $item['priceGuests'] : null,
                    self::dateTime((string) ($item['registrationClose'] ?? '')),
                );
                DB::$events->setFacts(
                    $eventId,
                    self::text($item['startTime'] ?? null, 100),
                    self::text($item['location'] ?? null, 255),
                    !array_key_exists('handicapRelevant', $item) || filter_var($item['handicapRelevant'], FILTER_VALIDATE_BOOLEAN),
                );
                if (Flavor::enabled('birdiePool')) {
                    DB::$events->setBirdiePar($eventId, self::birdiePar($item['birdiePar'] ?? null));
                }
                $created++;
            } catch (Exception $e) {
                logger()->error('Bulk event creation failed: ' . $e->getMessage());
            }
        }

        return Response::json(new BulkResultDto($created));
    }

    /** Run `$action($eventId)` if the event exists, else 404. */
    private function withEvent(array $params, callable $action): Response
    {
        $eventId = (int) $params['id'];
        if (DB::$events->get($eventId, (int) User::id()) === null) {
            return Response::apiError('events.not_found', HttpStatus::NOT_FOUND);
        }
        return $action($eventId);
    }

    /** Run `$action($eventId, $guestId)` if the event exists and the guest belongs to it, else 404. */
    private function withGuest(array $params, callable $action): Response
    {
        return $this->withEvent($params, function (int $id) use ($params, $action) {
            $guestId = (int) $params['guestId'];
            $guest = DB::$guests->get($guestId);
            if ($guest === null || $guest->eventId !== $id) {
                return Response::apiError('guests.not_found', HttpStatus::NOT_FOUND);
            }
            return $action($id, $guestId);
        });
    }

    private function isRegistered(int $eventId, int $userId): bool
    {
        foreach (DB::$events->registrations($eventId) as $registration) {
            if ($registration->userId === $userId) {
                return true;
            }
        }
        return false;
    }

    /** @return array<string, array{key: string, params?: array<string, scalar>}> */
    private function validateEvent(Request $request, bool $withDate): array
    {
        $rules = [
            new ValidationRule('name', ['required', 'string', 'max' => 255]),
            new ValidationRule('capacity', ['required', 'integer', 'min' => 1]),
        ];
        if ($withDate) {
            $rules[] = new ValidationRule('date', ['required', 'date']);
        }
        $errors = $request->validate($rules)->fieldErrors();

        if (self::dateTime($request->getString('registrationClose')) === false) {
            $errors['registrationClose'] = ['key' => 'validation.date'];
        }
        $photos = trim($request->getString('photosUrl'));
        if ($photos !== '' && (!preg_match('#^https://[^\s]+$#', $photos) || mb_strlen($photos) > 500)) {
            $errors['photosUrl'] = ['key' => 'events.photos_url_invalid'];
        }
        if (!in_array($request->getString('birdiePar'), ['', '3', '4', '5'], true)) {
            $errors['birdiePar'] = ['key' => 'validation.in'];
        }
        foreach (['startTime' => 100, 'location' => 255] as $field => $max) {
            if (mb_strlen(trim($request->getString($field))) > $max) {
                $errors[$field] = ['key' => 'validation.max', 'params' => ['max' => $max]];
            }
        }
        return $errors;
    }

    /** Start, golf course, "Vorgabewirksam" (default true) from the create/update form. */
    private function saveFacts(int $eventId, Request $request): void
    {
        DB::$events->setFacts(
            $eventId,
            $this->nullable($request, 'startTime'),
            $this->nullable($request, 'location'),
            $request->getBool('handicapRelevant', true),
        );
    }

    /** Birdie pool holes from the form (3, 4, 5; empty = none) – only in flavours with the birdie pool. */
    private function saveBirdiePar(int $eventId, Request $request): void
    {
        if (Flavor::enabled('birdiePool')) {
            DB::$events->setBirdiePar($eventId, self::birdiePar($request->getString('birdiePar')));
        }
    }

    private static function birdiePar(mixed $value): ?int
    {
        $par = is_scalar($value) ? (string) $value : '';
        return in_array($par, ['3', '4', '5'], true) ? (int) $par : null;
    }

    /** The next holes of the birdie rhythm: par 3 → 4 → 5 → 3 (3 when there was none). */
    public static function nextBirdiePar(?int $last): int
    {
        return $last === null || $last >= 5 ? 3 : $last + 1;
    }

    /** Trimmed text cut to the column size; empty = null (bulk items are not validated field by field). */
    private static function text(mixed $value, int $max): ?string
    {
        $text = is_string($value) ? trim($value) : '';
        return $text === '' ? null : mb_substr($text, 0, $max);
    }

    private function invalid(array $fields): Response
    {
        return Response::apiError('validation.failed', HttpStatus::UNPROCESSABLE_ENTITY, $fields);
    }

    private function nullable(Request $request, string $key): ?string
    {
        return $request->getString($key) ?: null;
    }

    /**
     * Normalise a `YYYY-MM-DDTHH:MM[:SS]` input to the stored `YYYY-MM-DD HH:MM:SS`.
     * Returns null for an empty value and false when the value is not a valid date-time.
     */
    public static function dateTime(string $value): string|false|null
    {
        if ($value === '') {
            return null;
        }
        $value = str_replace('T', ' ', $value);
        foreach (['Y-m-d H:i:s', 'Y-m-d H:i'] as $format) {
            $parsed = DateTime::createFromFormat('!' . $format, $value);
            if ($parsed !== false && $parsed->format($format) === $value) {
                return $parsed->format('Y-m-d H:i:00');
            }
        }
        return false;
    }

    private function detail(int $eventId): EventAdminDto
    {
        $event = DB::$events->get($eventId, (int) User::id());
        $social = DB::$socialEvents->getForTournament($eventId);

        return new EventAdminDto(
            EventSummaryDto::fromEvent($event),
            $event->mixed,
            $event->description,
            $event->priceMembers,
            $event->priceGuests,
            ApiDate::dateTime($event->registrationClose),
            array_map(AdminRegistrationDto::fromRegistration(...), DB::$events->registrations($eventId)),
            array_map(AdminGuestDto::fromGuest(...), DB::$guests->allForEvent($eventId)),
            array_map(UserOptionDto::fromUser(...), DB::$events->availableUsers($eventId)),
            $social === null ? null : SocialEventSummaryDto::fromSocialEvent($social),
            $event->startTime,
            $event->location,
            $event->handicapRelevant,
        );
    }
}
