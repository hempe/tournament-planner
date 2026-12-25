<?php

declare(strict_types=1);

namespace TP\Api\Dto;

/** Recurring events: every `dayOfWeek` (0 = Sunday) between the two dates, inclusive. */
final readonly class BulkRequest
{
    public function __construct(
        public string $startDate,
        public string $endDate,
        public int $dayOfWeek,
        public string $name,
        public int $capacity,
        public bool $mixed,
        public ?string $description,
        public ?string $priceMembers,
        public ?string $priceGuests,
        public ?int $registrationCloseDays,
        public ?string $registrationCloseTime,
        /** Start, free text ("9:32", "9:16–9:48 und 11:32–11:48"). */
        public ?string $startTime = null,
        /** Golf course. */
        public ?string $location = null,
        /** "Vorgabewirksam"; null = true (the default for new tournaments). */
        public ?bool $handicapRelevant = null,
        /** With a birdie pool: the holes follow the rhythm par 3 → 4 → 5 → 3, continuing from the last pool tournament. */
        public ?bool $birdiePool = null,
    ) {
    }
}
