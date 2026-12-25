<?php

declare(strict_types=1);

namespace TP\Models;

final class SocialRegistration
{
    public readonly string $displayName;

    public function __construct(
        public readonly int $id,
        public readonly int $socialEventId,
        public readonly ?int $userId,
        public readonly ?string $firstName,
        public readonly ?string $lastName,
        public readonly ?string $email,
        public readonly ?int $tableId,
        public readonly ?int $tableNumber,
        public readonly ?int $menuId,
        public readonly ?string $menuName,
        public readonly string $timestamp,
        /** Member who brought this guest (null for members and for guests registered on their own). */
        public readonly ?int $guestOfUserId = null,
        public readonly ?string $guestOfName = null,
        public readonly ?int $starterId = null,
        public readonly ?string $starterName = null,
    ) {
        $this->displayName = $userId !== null
            ? ($firstName !== null ? trim("$firstName $lastName") : '')
            : trim("$firstName $lastName");
    }
}
