<?php

declare(strict_types=1);

namespace TP\Api\Dto;

use TP\Models\SocialRegistration;

final readonly class SocialRegistrationDto
{
    public function __construct(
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
        return new self($r->menuId, $r->menuName, $r->tableId, $r->tableNumber, $r->starterId, $r->starterName);
    }
}
