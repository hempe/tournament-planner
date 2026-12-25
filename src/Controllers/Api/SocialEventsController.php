<?php

declare(strict_types=1);

namespace TP\Controllers\Api;

use TP\Api\Dto\MenuDto;
use TP\Api\Dto\SocialEventDetailDto;
use TP\Api\Dto\SocialEventSummaryDto;
use TP\Api\Dto\SocialGuestDto;
use TP\Api\Dto\SocialGuestInfoDto;
use TP\Api\Dto\SocialGuestRequest;
use TP\Api\Dto\SocialMemberGuestRequest;
use TP\Api\Dto\SocialParticipantDto;
use TP\Api\Dto\SocialRegisterRequest;
use TP\Api\Dto\SocialRegistrationDto;
use TP\Api\Dto\TableDto;
use TP\Api\Dto\ApiDate;
use TP\Core\Attributes\Body;
use TP\Core\Attributes\Delete;
use TP\Core\Attributes\Feature;
use TP\Core\Attributes\Get;
use TP\Core\Attributes\Middleware;
use TP\Core\Attributes\Patch;
use TP\Core\Attributes\Post;
use TP\Core\Attributes\Returns;
use TP\Core\Attributes\RoutePrefix;
use TP\Core\HttpStatus;
use TP\Core\RateLimiter;
use TP\Core\Request;
use TP\Core\Response;
use TP\Core\ValidationRule;
use TP\Middleware\AuthMiddleware;
use TP\Middleware\CsrfMiddleware;
use TP\Models\DB;
use TP\Models\SocialRegistration;
use TP\Models\User;
use TP\Services\SocialChoice;

#[Feature('socialEvents')]
#[RoutePrefix('/api/social-events')]
#[Middleware(CsrfMiddleware::class)]
final class SocialEventsController
{
    #[Get('/{id}')]
    #[Middleware(AuthMiddleware::class)]
    #[Returns(SocialEventDetailDto::class)]
    public function show(Request $request, array $params): Response
    {
        $detail = $this->detail((int) $params['id'], (int) User::id());

        return $detail === null
            ? Response::apiError('social_events.not_found', HttpStatus::NOT_FOUND)
            : Response::json($detail);
    }

    #[Post('/{id}/registrations')]
    #[Middleware(AuthMiddleware::class)]
    #[Body(SocialRegisterRequest::class)]
    #[Returns(SocialEventDetailDto::class)]
    public function register(Request $request, array $params): Response
    {
        $id = (int) $params['id'];
        $userId = (int) User::id();

        $socialEvent = DB::$socialEvents->get($id, $userId);
        if ($socialEvent === null) {
            return Response::apiError('social_events.not_found', HttpStatus::NOT_FOUND);
        }
        if ($socialEvent->isLocked) {
            return Response::apiError('social_events.locked_message', HttpStatus::CONFLICT);
        }
        if ($socialEvent->userRegistered === 1) {
            return Response::json($this->detail($id, $userId));
        }

        $choice = SocialChoice::fromRequest($request, $id);
        if ($choice instanceof Response) {
            return $choice;
        }

        DB::$socialEvents->register($id, $userId, $choice->menuId, $choice->tableId, $choice->starterId);

        return Response::json($this->detail($id, $userId));
    }

    #[Patch('/{id}/registrations/me')]
    #[Middleware(AuthMiddleware::class)]
    #[Body(SocialRegisterRequest::class)]
    #[Returns(SocialEventDetailDto::class)]
    public function changeRegistration(Request $request, array $params): Response
    {
        $id = (int) $params['id'];
        $userId = (int) User::id();

        $socialEvent = DB::$socialEvents->get($id, $userId);
        if ($socialEvent === null) {
            return Response::apiError('social_events.not_found', HttpStatus::NOT_FOUND);
        }
        if ($socialEvent->isLocked) {
            return Response::apiError('social_events.locked_message', HttpStatus::CONFLICT);
        }
        $current = DB::$socialEvents->getUserRegistration($id, $userId);
        if ($current === null) {
            return Response::apiError('social_events.not_registered', HttpStatus::NOT_FOUND);
        }

        $choice = SocialChoice::fromRequest($request, $id, newPerson: false, currentTableId: $current->tableId);
        if ($choice instanceof Response) {
            return $choice;
        }

        DB::$socialEvents->updateRegistration($current->id, $choice->menuId, $choice->tableId, $choice->starterId);

        return Response::json($this->detail($id, $userId));
    }

    /** A registered member brings a guest (linked to them; removed when they unregister). */
    #[Feature('guests')]
    #[Post('/{id}/registrations/me/guests')]
    #[Middleware(AuthMiddleware::class)]
    #[Body(SocialMemberGuestRequest::class)]
    #[Returns(SocialEventDetailDto::class)]
    public function addOwnGuest(Request $request, array $params): Response
    {
        $id = (int) $params['id'];
        $userId = (int) User::id();

        $error = $this->ownRegistrationError($id, $userId);
        if ($error !== null) {
            return $error;
        }

        $validation = $request->validate([
            new ValidationRule('firstName', ['required', 'string', 'max' => 255]),
            new ValidationRule('lastName', ['required', 'string', 'max' => 255]),
        ]);
        if (!$validation->isValid) {
            return Response::apiError('validation.failed', HttpStatus::UNPROCESSABLE_ENTITY, $validation->fieldErrors());
        }

        $choice = SocialChoice::fromRequest($request, $id);
        if ($choice instanceof Response) {
            return $choice;
        }

        DB::$socialEvents->registerGuest(
            $id,
            trim($request->getString('firstName')),
            trim($request->getString('lastName')),
            '',
            $choice->menuId,
            $choice->tableId,
            $userId,
            $choice->starterId,
        );

        return Response::json($this->detail($id, $userId));
    }

    /** The member removes a guest they brought. */
    #[Feature('guests')]
    #[Delete('/{id}/registrations/me/guests/{registrationId}')]
    #[Middleware(AuthMiddleware::class)]
    #[Returns(SocialEventDetailDto::class)]
    public function removeOwnGuest(Request $request, array $params): Response
    {
        $id = (int) $params['id'];
        $userId = (int) User::id();

        $error = $this->ownRegistrationError($id, $userId);
        if ($error !== null) {
            return $error;
        }

        $guest = $this->ownGuest($id, $userId, (int) $params['registrationId']);
        if ($guest === null) {
            return Response::apiError('social_events.not_found', HttpStatus::NOT_FOUND);
        }

        DB::$socialEvents->deleteRegistration($guest->id);

        return Response::json($this->detail($id, $userId));
    }

    /** The member changes menu and table of a guest they brought (same rules as changing the own registration). */
    #[Feature('guests')]
    #[Patch('/{id}/registrations/me/guests/{registrationId}')]
    #[Middleware(AuthMiddleware::class)]
    #[Body(SocialRegisterRequest::class)]
    #[Returns(SocialEventDetailDto::class)]
    public function changeOwnGuest(Request $request, array $params): Response
    {
        $id = (int) $params['id'];
        $userId = (int) User::id();

        $error = $this->ownRegistrationError($id, $userId);
        if ($error !== null) {
            return $error;
        }

        $guest = $this->ownGuest($id, $userId, (int) $params['registrationId']);
        if ($guest === null) {
            return Response::apiError('social_events.not_found', HttpStatus::NOT_FOUND);
        }

        $choice = SocialChoice::fromRequest($request, $id, newPerson: false, currentTableId: $guest->tableId);
        if ($choice instanceof Response) {
            return $choice;
        }

        DB::$socialEvents->updateRegistration($guest->id, $choice->menuId, $choice->tableId, $choice->starterId);

        return Response::json($this->detail($id, $userId));
    }

    /** A guest this member brought to this social event, by registration id. */
    private function ownGuest(int $socialEventId, int $userId, int $registrationId): ?SocialRegistration
    {
        foreach (DB::$socialEvents->guestsOf($socialEventId, $userId) as $guest) {
            if ($guest->id === $registrationId) {
                return $guest;
            }
        }
        return null;
    }

    /** 404 unknown event, 409 locked, 404 when the member is not registered; null when all is fine. */
    private function ownRegistrationError(int $id, int $userId): ?Response
    {
        $socialEvent = DB::$socialEvents->get($id, $userId);
        if ($socialEvent === null) {
            return Response::apiError('social_events.not_found', HttpStatus::NOT_FOUND);
        }
        if ($socialEvent->isLocked) {
            return Response::apiError('social_events.locked_message', HttpStatus::CONFLICT);
        }
        if (DB::$socialEvents->getUserRegistration($id, $userId) === null) {
            return Response::apiError('social_events.not_registered', HttpStatus::NOT_FOUND);
        }
        return null;
    }

    #[Delete('/{id}/registrations/me')]
    #[Middleware(AuthMiddleware::class)]
    #[Returns(SocialEventDetailDto::class)]
    public function unregister(Request $request, array $params): Response
    {
        $id = (int) $params['id'];
        $userId = (int) User::id();

        $socialEvent = DB::$socialEvents->get($id, $userId);
        if ($socialEvent === null) {
            return Response::apiError('social_events.not_found', HttpStatus::NOT_FOUND);
        }
        if ($socialEvent->isLocked) {
            return Response::apiError('social_events.locked_message', HttpStatus::CONFLICT);
        }

        DB::$socialEvents->unregister($id, $userId);

        return Response::json($this->detail($id, $userId));
    }

    #[Feature('guests')]
    #[Get('/{id}/guest-info')]
    #[Returns(SocialGuestInfoDto::class)]
    public function guestInfo(Request $request, array $params): Response
    {
        $id = (int) $params['id'];
        $socialEvent = DB::$socialEvents->get($id, 0);
        if ($socialEvent === null) {
            return Response::apiError('social_events.not_found', HttpStatus::NOT_FOUND);
        }

        return Response::json(new SocialGuestInfoDto(
            SocialEventSummaryDto::fromSocialEvent($socialEvent),
            $socialEvent->description,
            array_map(MenuDto::fromMenu(...), DB::$socialEvents->menus($id)),
            array_map(TableDto::fromTable(...), DB::$socialEvents->tables($id)),
            array_map(MenuDto::fromMenu(...), DB::$socialEvents->starters($id)),
        ));
    }

    #[Feature('guests')]
    #[Post('/{id}/guests')]
    #[Body(SocialGuestRequest::class)]
    public function addGuest(Request $request, array $params): Response
    {
        $id = (int) $params['id'];
        $socialEvent = DB::$socialEvents->get($id, 0);
        if ($socialEvent === null) {
            return Response::apiError('social_events.not_found', HttpStatus::NOT_FOUND);
        }

        // Honeypot: bots fill the hidden field. Pretend it worked, store nothing.
        if ($request->getString('website') !== '') {
            return Response::noContent();
        }

        $isAdmin = User::admin();
        // Locked events only accept guests from admins
        if (!$isAdmin && $socialEvent->isLocked) {
            return Response::apiError('social_events.locked_message', HttpStatus::CONFLICT);
        }

        $hasMenus = DB::$socialEvents->menus($id) !== [];
        $rules = [
            new ValidationRule('firstName', ['required', 'string', 'max' => 255]),
            new ValidationRule('lastName', ['required', 'string', 'max' => 255]),
            new ValidationRule('email', $this->emailRules($isAdmin, $request)),
        ];
        if ($hasMenus) {
            $rules[] = new ValidationRule('menuId', ['required', 'integer']);
        }
        if (DB::$socialEvents->starters($id) !== []) {
            $rules[] = new ValidationRule('starterId', ['required', 'integer']);
        }
        $validation = $request->validate($rules);
        if (!$validation->isValid) {
            return Response::apiError('validation.failed', HttpStatus::UNPROCESSABLE_ENTITY, $validation->fieldErrors());
        }

        if (!$isAdmin && !RateLimiter::fromEnvironment()->hit('guest:' . $request->clientIp(), 10, 3600)) {
            return Response::apiError('errors.too_many_requests', HttpStatus::TOO_MANY_REQUESTS);
        }

        $choice = SocialChoice::fromRequest($request, $id);
        if ($choice instanceof Response) {
            return $choice;
        }

        DB::$socialEvents->registerGuest(
            $id,
            $request->getString('firstName'),
            $request->getString('lastName'),
            $request->getString('email'),
            $choice->menuId,
            $choice->tableId,
            starterId: $choice->starterId,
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

    private function detail(int $id, int $userId): ?SocialEventDetailDto
    {
        $socialEvent = DB::$socialEvents->get($id, $userId);
        if ($socialEvent === null) {
            return null;
        }

        $mine = DB::$socialEvents->getUserRegistration($id, $userId);

        return new SocialEventDetailDto(
            SocialEventSummaryDto::fromSocialEvent($socialEvent),
            $socialEvent->description,
            ApiDate::dateTime($socialEvent->registrationClose),
            array_map(MenuDto::fromMenu(...), DB::$socialEvents->menus($id)),
            array_map(TableDto::fromTable(...), DB::$socialEvents->tables($id)),
            $mine === null ? null : SocialRegistrationDto::fromRegistration($mine),
            array_map(SocialParticipantDto::fromRegistration(...), DB::$socialEvents->registrations($id)),
            array_map(SocialGuestDto::fromRegistration(...), DB::$socialEvents->guestsOf($id, $userId)),
            array_map(MenuDto::fromMenu(...), DB::$socialEvents->starters($id)),
        );
    }
}
