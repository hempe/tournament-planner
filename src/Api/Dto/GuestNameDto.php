<?php

declare(strict_types=1);

namespace TP\Api\Dto;

use TP\Models\EventGuest;

final readonly class GuestNameDto
{
    public function __construct(
        public string $firstName,
        public string $lastName,
        /** Only for admins and the "Kommentare lesen" role; null for everyone else. */
        public ?string $comment,
    ) {
    }

    public static function fromGuest(EventGuest $g, bool $withComment = false): self
    {
        return new self($g->firstName, $g->lastName, $withComment && $g->comment !== '' ? $g->comment : null);
    }
}
