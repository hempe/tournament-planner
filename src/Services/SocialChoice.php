<?php

declare(strict_types=1);

namespace TP\Services;

use TP\Core\HttpStatus;
use TP\Core\Request;
use TP\Core\Response;
use TP\Models\DB;

/**
 * Menu and table choice for a social-event registration (members, guests, admins), validated once:
 * a menu is required when the event has menus, menu and table must belong to the event,
 * and neither the event nor the chosen table may be full.
 */
final class SocialChoice
{
    private function __construct(
        public readonly ?int $menuId,
        public readonly ?int $tableId,
    ) {
    }

    /**
     * Reads `menuId` / `tableId` from the request and checks them; returns the error response if invalid.
     *
     * @param bool $newPerson false when an existing registration changes — it adds nobody, so the event-full check is skipped
     * @param ?int $currentTableId the registration's current table, which never counts as full for it
     */
    public static function fromRequest(
        Request $request,
        int $socialEventId,
        bool $newPerson = true,
        ?int $currentTableId = null,
    ): self|Response {
        $hasMenus = DB::$socialEvents->menus($socialEventId) !== [];
        $menuId = $hasMenus ? self::optionalInt($request, 'menuId') : null;
        $tableId = self::optionalInt($request, 'tableId');

        if ($hasMenus && $menuId === null) {
            return self::invalidField('menuId', 'social_events.invalid_menu');
        }
        if ($menuId !== null && !DB::$socialEvents->menuBelongsToEvent($menuId, $socialEventId)) {
            return self::invalidField('menuId', 'social_events.invalid_menu');
        }
        if ($tableId !== null && !DB::$socialEvents->tableBelongsToEvent($tableId, $socialEventId)) {
            return self::invalidField('tableId', 'social_events.invalid_table');
        }
        if ($newPerson && DB::$socialEvents->isFull($socialEventId)) {
            return Response::apiError('social_events.event_full', HttpStatus::CONFLICT);
        }
        if ($tableId !== null && $tableId !== $currentTableId && DB::$socialEvents->isTableFull($tableId)) {
            return Response::apiError('social_events.table_full', HttpStatus::CONFLICT);
        }

        return new self($menuId, $tableId);
    }

    private static function optionalInt(Request $request, string $key): ?int
    {
        return $request->has($key) && $request->getString($key) !== '' ? $request->getInt($key) : null;
    }

    private static function invalidField(string $field, string $key): Response
    {
        return Response::apiError('validation.failed', HttpStatus::UNPROCESSABLE_ENTITY, [
            $field => ['key' => $key],
        ]);
    }
}
