<?php

declare(strict_types=1);

namespace TP\Models;

final class Event
{
    public readonly int $available;
    public readonly ?int $cartsAvailable;

    public function __construct(
        public readonly int $id,
        public readonly bool $isLocked,
        public readonly string $date,
        public readonly string $name,
        public readonly int $capacity,
        public readonly int $joined,
        public readonly int $onWaitList,
        public readonly int $userState,
        public readonly bool $mixed = true,
        public readonly ?string $description = null,
        public readonly ?string $priceMembers = null,
        public readonly ?string $priceGuests = null,
        public readonly ?string $registrationClose = null,
        /** Locked by an admin (isLocked is also true when the date or deadline passed). */
        public readonly bool $manuallyLocked = false,
        /** Number of carts, null when the tournament offers none. */
        public readonly ?int $carts = null,
        /** Carts held by registrations (waitlist included). */
        public readonly int $cartsTaken = 0,
        /** Start, free text ("9:32", "9:16–9:48 und 11:32–11:48"). */
        public readonly ?string $startTime = null,
        /** Golf course. */
        public readonly ?string $location = null,
        /** Counts for the handicap ("Vorgabewirksam"); false = fun tournament. */
        public readonly bool $handicapRelevant = true,
        /** Birdie pool: the holes that count (3, 4 or 5 = par 3 / 4 / 5 holes); null = no pool. */
        public readonly ?int $birdiePar = null,
        /** Link to the tournament's photos on the club site; null = none. */
        public readonly ?string $photosUrl = null,
    ) {
        $this->available = $capacity - $joined;
        $this->cartsAvailable = $carts === null ? null : max(0, $carts - $cartsTaken);
    }

}