<?php

declare(strict_types=1);

namespace TP\Api\Dto;

use TP\Core\Attributes\ArrayOf;

final readonly class EventDetailDto
{
    public function __construct(
        public EventSummaryDto $event,
        public ?string $description,
        public ?string $priceMembers,
        public ?string $priceGuests,
        public ?string $registrationClose,
        public ?MyRegistrationDto $myRegistration,
        #[ArrayOf(ParticipantDto::class)] public array $participants,
        #[ArrayOf(GuestNameDto::class)] public array $guests,
        public ?SocialEventSummaryDto $socialEvent,
        /** Start, free text; null = not set. */
        public ?string $startTime = null,
        /** Golf course; null = not set. */
        public ?string $location = null,
        /** "Vorgabewirksam" (El Faro; the Amigos flavour hides it). */
        public bool $handicapRelevant = true,
    ) {
    }
}
