<?php

declare(strict_types=1);

namespace TP\Services;

use TP\Core\HttpStatus;
use TP\Core\Request;
use TP\Core\Response;
use TP\Models\DB;
use TP\Models\Event;

/** The limited carts of a tournament, shared by the member and the admin routes. */
final class CartRules
{
    /**
     * Gives the member a cart (`$cart`) or takes it back. Returns the 409 when the tournament offers
     * no carts or none is left; null when done.
     */
    public static function take(Event $event, int $userId, bool $cart): ?Response
    {
        if ($cart && $event->carts === null) {
            return Response::apiError('events.no_carts', HttpStatus::CONFLICT);
        }
        if (!DB::$events->setCart($event->id, $userId, $cart)) {
            return Response::apiError('events.no_cart_left', HttpStatus::CONFLICT);
        }
        return null;
    }

    /**
     * The `carts` field of the tournament form: empty = none offered, else a whole number >= 0 and
     * not below the carts already taken. Returns [value, field error or null].
     *
     * @return array{0: ?int, 1: ?array{key: string, params?: array<string, scalar>}}
     */
    public static function limitFromRequest(Request $request, int $taken): array
    {
        $raw = $request->has('carts') ? trim($request->getString('carts')) : '';
        if ($raw === '') {
            return $taken > 0
                ? [null, ['key' => 'events.carts_below_taken', 'params' => ['count' => $taken]]]
                : [null, null];
        }
        if (!ctype_digit($raw)) {
            return [null, ['key' => 'validation.integer']];
        }
        $limit = (int) $raw;
        if ($limit < $taken) {
            return [null, ['key' => 'events.carts_below_taken', 'params' => ['count' => $taken]]];
        }
        return [$limit, null];
    }
}
