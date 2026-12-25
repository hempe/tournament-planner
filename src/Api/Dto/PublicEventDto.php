<?php

declare(strict_types=1);

namespace TP\Api\Dto;

use TP\Core\Flavor;
use TP\Services\RulesFiles;
use TP\Models\Event;

final readonly class PublicEventDto
{
    public function __construct(
        public int $id,
        public string $name,
        public string $date,
        public ?string $description,
        public ?string $priceMembers,
        public ?string $priceGuests,
        public ?string $registrationClose,
        public bool $isLocked,
        /** Start, free text; null = not set. */
        public ?string $startTime = null,
        /** Golf course; null = not set. */
        public ?string $location = null,
        /** "Vorgabewirksam" (El Faro; the Amigos flavour hides it). */
        public bool $handicapRelevant = true,
        /** Birdie pool holes (3, 4, 5); null = no pool – guests may join it too. */
        public ?int $birdiePar = null,
        /** A rules PDF is uploaded (GET /api/events/{id}/rules). */
        public bool $hasRules = false,
        public ?string $photosUrl = null,
    ) {
    }

    public static function fromEvent(Event $e): self
    {
        return new self(
            $e->id,
            $e->name,
            ApiDate::date($e->date),
            $e->description,
            $e->priceMembers,
            $e->priceGuests,
            ApiDate::dateTime($e->registrationClose),
            $e->isLocked,
            $e->startTime,
            $e->location,
            $e->handicapRelevant,
            Flavor::enabled('birdiePool') ? $e->birdiePar : null,
            RulesFiles::exists($e->id),
            $e->photosUrl,
        );
    }
}
