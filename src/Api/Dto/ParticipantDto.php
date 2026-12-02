<?php

declare(strict_types=1);

namespace TP\Api\Dto;

use TP\Core\Flavor;
use TP\Models\EventRegistration;

final readonly class ParticipantDto
{
    public function __construct(
        public string $name,
        public RegistrationState $state,
        public ?float $handicap,
        /** Only for admins and the "Kommentare lesen" role; null for everyone else. */
        public ?string $comment,
    ) {
    }

    public static function fromRegistration(EventRegistration $r, bool $withComment = false): self
    {
        return new self(
            $r->name,
            RegistrationState::fromDb($r->state),
            Flavor::hasUserField('handicap') ? $r->handicap : null,
            $withComment && $r->comment !== '' ? $r->comment : null,
        );
    }
}
