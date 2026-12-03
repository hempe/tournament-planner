<?php

declare(strict_types=1);

namespace TP\Api\Dto;

use TP\Core\Attributes\ArrayOf;

final readonly class CalendarDto
{
    public function __construct(
        public string $month,
        #[ArrayOf(EventSummaryDto::class)] public array $events,
        #[ArrayOf(SocialEventSummaryDto::class)] public array $socialEvents,
        /**
         * Month strip on phones (YYYY-MM, oldest first): the current month, the months with entries directly before it
         * (the running season) and every month with entries in the next 12 months. Relative to today, not to `month`.
         */
        #[ArrayOf('string')] public array $months = [],
    ) {
    }
}
