<?php

declare(strict_types=1);

namespace TP\Controllers\Api;

use DateTime;
use TP\Api\Dto\CalendarDto;
use TP\Api\Dto\EventSummaryDto;
use TP\Api\Dto\SocialEventSummaryDto;
use TP\Core\Attributes\Get;
use TP\Core\Attributes\Middleware;
use TP\Core\Attributes\Returns;
use TP\Core\Attributes\RoutePrefix;
use TP\Core\HttpStatus;
use TP\Core\Request;
use TP\Core\Response;
use TP\Middleware\CsrfMiddleware;
use TP\Models\DB;
use TP\Models\User;

#[RoutePrefix('/api/calendar')]
#[Middleware(CsrfMiddleware::class)]
final class CalendarController
{
    #[Get('/{month}')]
    #[Returns(CalendarDto::class)]
    public function month(Request $request, array $params): Response
    {
        $month = (string) $params['month'];
        if (!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $month)) {
            return Response::apiError('errors.not_found', HttpStatus::NOT_FOUND);
        }

        $date = new DateTime("{$month}-01");
        $loggedIn = User::loggedIn();
        $events = $loggedIn ? DB::$events->all($date) : DB::$events->allForGuest($date);
        $socialEvents = $loggedIn ? DB::$socialEvents->all($date) : DB::$socialEvents->allForGuest($date);

        $byDate = fn(object $a, object $b): int => [$a->date, $a->id] <=> [$b->date, $b->id];
        usort($events, $byDate);
        usort($socialEvents, $byDate);

        return Response::json(new CalendarDto(
            $month,
            array_map(EventSummaryDto::fromEvent(...), $events),
            array_map(SocialEventSummaryDto::fromSocialEvent(...), $socialEvents),
            self::stripMonths($loggedIn),
        ));
    }

    /**
     * The months of the phone month strip: the current month; before it only the unbroken run of months with entries
     * (the running season – in June the past season is not repeated); after it every month with entries in the next
     * 12 months. Visitors only count tournaments (they don't see dinners).
     *
     * @return list<string>
     */
    public static function stripMonths(bool $withDinners, ?DateTime $today = null): array
    {
        $today ??= new DateTime();
        $current = $today->format('Y-m');
        $from = (clone $today)->modify('first day of -12 months')->format('Y-m-01');
        $to = (clone $today)->modify('last day of +12 months')->format('Y-m-t');

        $withEntries = DB::$events->monthsWithEntries($from, $to);
        if ($withDinners) {
            $withEntries = array_merge($withEntries, DB::$socialEvents->monthsWithEntries($from, $to));
        }
        $withEntries = array_flip(array_unique($withEntries));

        $past = [];
        for ($m = (clone $today)->modify('first day of -1 month'); isset($withEntries[$m->format('Y-m')]); $m->modify('-1 month')) {
            array_unshift($past, $m->format('Y-m'));
        }
        $future = array_values(array_filter(array_keys($withEntries), fn(string $month) => $month > $current));
        sort($future);

        return [...$past, $current, ...$future];
    }
}
