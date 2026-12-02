<?php

declare(strict_types=1);

namespace TP\Api\Dto;

use TP\Core\Flavor;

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
    ) {
    }

    public static function fromEvent(Event $event): self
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
        );
    }
}
