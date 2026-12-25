<?php

declare(strict_types=1);

namespace TP\Api\Dto;

/** Dates: `date` is YYYY-MM-DD, `registrationClose` is YYYY-MM-DDTHH:MM. */
final readonly class EventRequest
{
    public function __construct(
        public string $name,
        public string $date,
        public int $capacity,
        public bool $mixed,
        public ?string $description,
        public ?string $priceMembers,
        public ?string $priceGuests,
        public ?string $registrationClose,
        /** Number of carts; null or empty = the tournament offers none. */
        public ?int $carts = null,
        /** Start, free text ("9:32", "9:16–9:48 und 11:32–11:48"). */
        public ?string $startTime = null,
        /** Golf course. */
        public ?string $location = null,
        /** "Vorgabewirksam"; null = true (the default for new tournaments). */
        public ?bool $handicapRelevant = null,
        /** Birdie pool holes: 3, 4 or 5; null = no pool (El Faro). */
        public ?int $birdiePar = null,
        /** Link to the tournament's photos (https://…); empty = none. */
        public ?string $photosUrl = null,
    ) {
    }
}
