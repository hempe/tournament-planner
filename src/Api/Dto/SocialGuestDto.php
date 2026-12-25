<?php

declare(strict_types=1);

namespace TP\Api\Dto;

use TP\Models\SocialRegistration;

/** A guest the logged-in member brought; `id` is the registration id used to remove it. */
final readonly class SocialGuestDto
{
    public function __construct(
        public int $id,
        public string $name,
        public ?int $menuId,
        public ?string $menuName,
        public ?int $tableId,
        public ?int $tableNumber,
        public ?int $starterId,
        public ?string $starterName,
    ) {
    }

    public static function fromRegistration(SocialRegistration $r): self
    {
        return new self($r->id, $r->displayName, $r->menuId, $r->menuName, $r->tableId, $r->tableNumber, $r->starterId, $r->starterName);
    }
}
