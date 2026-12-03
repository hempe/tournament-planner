<?php

declare(strict_types=1);

namespace TP\Services;

use TP\Core\Flavor;
use TP\Core\Response;
use TP\Models\DB;
use TP\Models\User;

/**
 * CSV export of all users for the admin (Benutzer list): the personal columns the flavour has – no technical id, no
 * roles (admin, "Kommentare lesen"), no password.
 */
final class UserExport
{
    public static function csvResponse(): Response
    {
        $gender = Flavor::enabled('genderSplit');
        $labels = ['memberNumber' => 'users.member_number', 'rfeg' => 'users.rfeg', 'phone' => 'users.phone', 'handicap' => 'users.handicap', 'priority' => 'users.priority_short'];
        $fields = array_values(array_filter(array_keys($labels), fn(string $field) => Flavor::hasUserField($field)));

        $rows = [[
            __('users.username'),
            __('users.first_name'),
            __('users.last_name'),
            ...($gender ? [__('events.export_col_gender')] : []),
            ...array_map(fn(string $f) => __($labels[$f]), $fields),
        ]];
        foreach (DB::$users->all() as $user) {
            $rows[] = [
                $user->username,
                $user->firstName ?? '',
                $user->lastName ?? '',
                ...($gender ? [$user->male ? __('users.mr') : __('users.mrs')] : []),
                ...array_map(fn(string $f) => self::value($user, $f), $fields),
            ];
        }

        return Csv::response($rows, 'benutzer_' . date('Y-m-d') . '.csv');
    }

    private static function value(User $user, string $field): string
    {
        return match ($field) {
            'memberNumber' => $user->memberNumber ?? '',
            'rfeg' => $user->rfeg ?? '',
            'phone' => $user->phone ?? '',
            'handicap' => $user->handicap === null ? '' : (string) $user->handicap,
            'priority' => $user->priority === null ? '' : (string) $user->priority,
            default => '',
        };
    }
}
