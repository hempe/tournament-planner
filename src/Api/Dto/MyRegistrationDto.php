<?php

declare(strict_types=1);

namespace TP\Api\Dto;

use TP\Models\EventRegistration;

final readonly class MyRegistrationDto
{
    public function __construct(
        public RegistrationState $state,
        public string $comment,
        public bool $cart,
        /** On the waitlist: 1 = moves up next (promotion order); null when registered. */
        public ?int $waitlistPosition = null,
        /** Joined the birdie pool. */
        public bool $birdiePool = false,
    ) {
    }

    public static function fromRegistration(EventRegistration $r, ?int $waitlistPosition = null): self
    {
        $state = RegistrationState::fromDb($r->state);
        return new self($state, $r->comment, $r->cart, $state === RegistrationState::Waitlist ? $waitlistPosition : null, $r->birdiePool);
    }
}
