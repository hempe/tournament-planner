<?php

declare(strict_types=1);

namespace TP\Api\Dto;

use TP\Models\SocialRegistration;

final readonly class AdminSocialRegistrationDto
{
    public function __construct(
        public int $id,
        public string $name,
        public ?string $email,
        public bool $isGuest,
        public ?int $menuId,
        public ?string $menuName,
        public ?int $tableId,
        public ?int $tableNumber,
        /** Name of the member who brought this guest. */
        public ?string $guestOf,
        public ?int $starterId,
        public ?string $starterName,
    ) {
    }

    public static function fromRegistration(SocialRegistration $r): self
    {
        return new self($r->id, $r->displayName, $r->email, $r->userId === null, $r->menuId, $r->menuName, $r->tableId, $r->tableNumber, $r->guestOfName, $r->starterId, $r->starterName);
    }
}
