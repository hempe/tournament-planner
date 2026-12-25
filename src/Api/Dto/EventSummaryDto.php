<?php

declare(strict_types=1);

namespace TP\Api\Dto;

use TP\Core\Flavor;
use TP\Services\RulesFiles;

use TP\Models\Event;

final readonly class EventSummaryDto
{
    public function __construct(
        public int $id,
        public string $name,
        public string $date,
        public int $capacity,
        public int $joined,
        public int $waitlist,
        public int $available,
        public bool $isLocked,
        public RegistrationState $userState,
        /** Locked by an admin; isLocked also covers a passed date or registration deadline. */
        public bool $manuallyLocked,
        /** Number of carts; null when the tournament offers none. */
        public ?int $carts,
        /** Carts still free (null when none are offered). */
        public ?int $cartsAvailable,
        /** Null when the flavour has no descriptions (the admin list uses it for the bulk edit). */
        public ?string $description,
        /** The linked dinner (admin tournament list only; null elsewhere or without one). */
        public ?int $socialEventId = null,
        /** Start, golf course, "Vorgabewirksam" – the admin list prefills the bulk "Ändern" with common values. */
        public ?string $startTime = null,
        public ?string $location = null,
        public bool $handicapRelevant = true,
        /** Birdie pool (El Faro): the holes that count – 3, 4 or 5 (par 3 / 4 / 5 holes); null = no pool. */
        public ?int $birdiePar = null,
        /** A rules PDF is uploaded (GET /api/events/{id}/rules). */
        public bool $hasRules = false,
        /** Link to the tournament's photos on the club site (opened in the browser); null = none. */
        public ?string $photosUrl = null,
    ) {
    }

    public static function fromEvent(Event $event, ?int $socialEventId = null): self
    {
        return new self(
            $event->id,
            $event->name,
            ApiDate::date($event->date),
            $event->capacity,
            $event->joined,
            $event->onWaitList,
            $event->available,
            $event->isLocked,
            RegistrationState::fromDb($event->userState),
            $event->manuallyLocked,
            $event->carts,
            $event->cartsAvailable,
            Flavor::enabled('description') ? $event->description : null,
            $socialEventId,
            $event->startTime,
            $event->location,
            $event->handicapRelevant,
            Flavor::enabled('birdiePool') ? $event->birdiePar : null,
            RulesFiles::exists($event->id),
            $event->photosUrl,
        );
    }
}
