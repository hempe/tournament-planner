<?php

declare(strict_types=1);

namespace TP\Models;

use DateTime;
use TP\Core\Flavor;
use Exception;

final class EventRepository extends BaseRepository
{
    private const QUERY_EVENT = "SELECT
                e.id,
                (e.locked = 1 OR e.date < NOW() OR (e.registration_close IS NOT NULL AND e.registration_close < NOW())) AS isLocked,
                e.locked AS manuallyLocked,
                e.name,
                e.date,
                e.capacity,
                e.mixed,
                e.description,
                e.price_members,
                e.price_guests,
                e.registration_close,
                e.carts,
                e.start_time,
                e.location,
                e.handicap_relevant,
                e.birdie_par,
                e.photos_url,
                (SELECT COUNT(*)
                    FROM event_users
                    WHERE cart = 1 AND eventId = e.id) AS cartsTaken,
                (SELECT COUNT(*)
                    FROM event_users
                    WHERE state = 1 AND eventId = e.id) AS joined,
                (SELECT COUNT(*)
                    FROM event_users
                    WHERE state = 2 AND eventId = e.id) AS waitList,
                COALESCE(eu.state, 0) AS userState
            FROM events e
            LEFT JOIN event_users eu ON eu.eventId = e.id
            AND eu.userId = ?";

    private const QUERY_REGISTERED_EVENTS = self::QUERY_EVENT;
    private const QUERY_EVENT_BY_ID = self::QUERY_EVENT . " WHERE e.id = ?";
    private const QUERY_ALL_EVENTS = self::QUERY_EVENT . " WHERE 1=1";
    /** Lists are chronological; the name and id break ties so the order is stable. */
    private const ORDER_BY_DATE = " ORDER BY e.date ASC, e.name ASC, e.id ASC";

    private function mapEvent(array $row): Event
    {
        return new Event(
            (int) $row['id'],
            (bool) $row['isLocked'],
            $row['date'],
            $row['name'],
            (int) $row['capacity'],
            (int) $row['joined'],
            (int) $row['waitList'],
            (int) $row['userState'],
            (bool) $row['mixed'],
            $row['description'] ?? null,
            $row['price_members'] ?? null,
            $row['price_guests'] ?? null,
            $row['registration_close'] ?? null,
            (bool) ($row['manuallyLocked'] ?? false),
            isset($row['carts']) ? (int) $row['carts'] : null,
            (int) ($row['cartsTaken'] ?? 0),
            $row['start_time'] ?? null,
            $row['location'] ?? null,
            (bool) ($row['handicap_relevant'] ?? true),
            isset($row['birdie_par']) ? (int) $row['birdie_par'] : null,
            $row['photos_url'] ?? null,
        );
    }

    /** @return Event[] */
    private function fetchEvents(
        string $query,
        string $types,
        array $params
    ): array {
        return $this->fetchMappedRows($query, $types, $params, fn($row) => $this->mapEvent($row));
    }

    /** @return User[] */
    public function availableUsers(int $eventId): array
    {
        $isAdmin = User::admin();
        $query = $isAdmin
            ? "SELECT u.id, u.username, u.admin, u.first_name, u.last_name FROM users AS u WHERE u.id NOT IN (SELECT r.userId FROM event_users AS r WHERE r.eventId = ?) ORDER BY u.last_name, u.first_name"
            : "SELECT u.id, u.username, u.admin, u.first_name, u.last_name FROM users AS u WHERE u.id = ? AND u.id NOT IN (SELECT r.userId FROM event_users AS r WHERE r.eventId = ?) ORDER BY u.last_name, u.first_name";

        $params = $isAdmin ? [$eventId] : [User::id(), $eventId];
        $types = $isAdmin ? "i" : "ii";

        return $this->fetchMappedRows($query, $types, $params, function ($row) {
            return new User((int) $row['id'], $row['username'], (bool) $row['admin'], firstName: $row['first_name'] ?? null, lastName: $row['last_name'] ?? null);
        });
    }

    public function delete(int $id): void
    {
        $this->executeUpdateQuery("DELETE FROM events WHERE id = ?", "i", [$id]);
    }

    public function update(int $id, string $name, int $capacity, bool $mixed = true, ?string $description = null, ?string $priceMembers = null, ?string $priceGuests = null, ?string $registrationClose = null): void
    {
        $this->executeUpdateQuery(
            "UPDATE events SET name = ?, capacity = ?, mixed = ?, description = ?, price_members = ?, price_guests = ?, registration_close = ? WHERE id = ?",
            "siissssi",
            [$name, $capacity, $mixed ? 1 : 0, $description, $priceMembers, $priceGuests, $registrationClose, $id]
        );
        $this->fix($id);
    }

    public function add(string $name, string $date, int $capacity, bool $locked = false, bool $mixed = true, ?string $description = null, ?string $priceMembers = null, ?string $priceGuests = null, ?string $registrationClose = null): int
    {
        $now = (new DateTime())->format('Y-m-d H:i:s');
        $this->executeUpdateQuery(
            "INSERT INTO events (name, date, capacity, locked, mixed, timestamp, description, price_members, price_guests, registration_close) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            "ssiiisssss",
            [$name, $date, $capacity, $locked ? 1 : 0, $mixed ? 1 : 0, $now, $description, $priceMembers, $priceGuests, $registrationClose]
        );

        $eventId = $this->fetchSingleValue("SELECT LAST_INSERT_ID()", "", []);
        if (!$eventId) {
            throw new Exception("Failed to create event");
        }

        return (int) $eventId;
    }

    public function lock(int $id): void
    {
        $this->executeUpdateQuery(
            "UPDATE events SET locked = 1 WHERE id = ?",
            "i",
            [$id]
        );
    }

    public function unlock(int $id): void
    {
        $this->executeUpdateQuery(
            "UPDATE events SET locked = 0 WHERE id = ?",
            "i",
            [$id]
        );
    }

    public function updateRegistrationComment(
        int $eventId,
        int $userId,
        string $comment
    ): void {
        $this->executeUpdateQuery(
            "UPDATE event_users SET comment = ? WHERE eventId = ? AND userId = ?",
            "sii",
            [$comment, $eventId, $userId]
        );
    }

    /** @return EventRegistration[] */
    public function registrations(int $eventId): array
    {
        $query = "SELECT
                r.id,
                r.comment,
                r.timestamp,
                r.state,
                r.cart,
                r.birdie_pool,
                u.id AS user_id,
                u.username,
                u.first_name,
                u.last_name,
                u.male,
                u.rfeg,
                u.member_number,
                u.handicap
            FROM event_users AS r
            JOIN users AS u ON r.userId = u.id
            WHERE r.eventId = ?
            ORDER BY r.state, "
            // Waitlist in promotion order (who moves up next, see promotionOrder()); registered alphabetically
            . (Flavor::waitlistByPriority() ? "IF(r.state = 2, u.prio IS NULL, 0), IF(r.state = 2, u.prio, 0), " : "")
            . "IF(r.state = 2, r.timestamp, 0), u.male DESC, u.last_name, u.first_name";

        return $this->fetchMappedRows(
            $query,
            "i",
            [$eventId],
            function ($row) {
                $displayName = trim(($row['first_name'] ?? '') . ' ' . ($row['last_name'] ?? ''))
                    ?: $row['username'];
                return new EventRegistration(
                    (int) $row['user_id'],
                    $displayName,
                    $row['comment'] ?? '',
                    $row['timestamp'],
                    (int) $row['state'],
                    (bool) $row['male'],
                    $row['rfeg'] ?? null,
                    $row['member_number'] ?? null,
                    $row['handicap'] === null ? null : (float) $row['handicap'],
                    (bool) $row['cart'],
                    (bool) $row['birdie_pool'],
                );
            }
        );
    }

    public function get(int $id, int $userId): ?Event
    {
        $rows = $this->fetchMappedRows(
            self::QUERY_EVENT_BY_ID,
            'ii',
            [$userId, $id],
            fn($row) => $this->mapEvent($row)
        );
        return $rows[0] ?? null;
    }

    /** @return Event[] */
    public function all(?DateTime $date = null): array
    {
        $query = self::QUERY_ALL_EVENTS;

        if ($date) {
            $query .= " AND MONTH(e.date) = ? AND YEAR(e.date) = ?";
            $userId = User::id();
            if ($userId === null) {
                return [];
            }
            return $this->fetchEvents(
                $query . self::ORDER_BY_DATE,
                'iii',
                [$userId, (int) $date->format('m'), (int) $date->format('Y')]
            );
        }

        $userId = User::id();
        if ($userId === null) {
            return [];
        }

        return $this->fetchEvents(
            $query . self::ORDER_BY_DATE,
            'i',
            [$userId]
        );
    }

    /** @return Event[] */
    public function getUpcoming(): array
    {
        $userId = User::id();
        if ($userId === null) {
            return [];
        }

        $query = self::QUERY_ALL_EVENTS . " AND e.date >= CURDATE() ORDER BY e.date ASC";
        return $this->fetchEvents(
            $query,
            'i',
            [$userId]
        );
    }

    /**
     * Registers (or re-registers) a member. With `$cart` they also take a cart if one is left;
     * otherwise they are registered without one (check the registration afterwards).
     */
    public function register(int $eventId, int $userId, string $comment, bool $cart = false, bool $birdiePool = false): void
    {
        $state = $this->fetchSingleValue(
            "SELECT IF(capacity > (SELECT count(*) FROM event_users WHERE state = 1 AND eventId = ?), 1, 2) as state FROM events WHERE id = ?",
            "ii",
            [$eventId, $eventId]
        );

        $this->executeUpdateQuery(
            "INSERT INTO event_users (userId, eventId, comment, state, timestamp) VALUES (?, ?, ?, ?, NOW()) ON DUPLICATE KEY UPDATE comment = VALUES(comment), state = VALUES(state), timestamp = NOW()",
            "iisi",
            [$userId, $eventId, $comment, $state]
        );

        $this->fix($eventId);
        $this->setCart($eventId, $userId, $cart);
        $this->setBirdiePool($eventId, $userId, $birdiePool);
    }

    /** Joins (true) or leaves the birdie pool; only tournaments with a pool keep a true. */
    public function setBirdiePool(int $eventId, int $userId, bool $birdiePool): void
    {
        $this->executeUpdateQuery(
            "UPDATE event_users SET birdie_pool = (? AND (SELECT birdie_par IS NOT NULL FROM events WHERE id = ?)) WHERE eventId = ? AND userId = ?",
            "iiii",
            [$birdiePool ? 1 : 0, $eventId, $eventId, $userId]
        );
    }

    /** Link to the tournament's photos (null = none). */
    public function setPhotosUrl(int $eventId, ?string $url): void
    {
        $this->executeUpdateQuery("UPDATE events SET photos_url = ? WHERE id = ?", "si", [$url, $eventId]);
    }

    /** Birdie pool holes (3, 4, 5) or null = no pool (kept apart from add()/update(), like the facts). */
    public function setBirdiePar(int $eventId, ?int $par): void
    {
        $this->executeUpdateQuery("UPDATE events SET birdie_par = ? WHERE id = ?", "ii", [$par, $eventId]);
    }

    /**
     * The par of the last tournament with a birdie pool before the date – the rhythm of new ones continues from there
     * (3 → 4 → 5 → 3). Null when there was none.
     */
    public function lastBirdieParBefore(string $date): ?int
    {
        $par = $this->fetchSingleValue(
            "SELECT birdie_par FROM events WHERE birdie_par IS NOT NULL AND date < ? ORDER BY date DESC, id DESC LIMIT 1",
            "s",
            [$date]
        );
        return $par === null || $par === false ? null : (int) $par;
    }

    /**
     * Sets the description of several tournaments in one statement (all or nothing).
     *
     * @param int[] $eventIds
     */
    public function setDescriptions(array $eventIds, ?string $description): void
    {
        if ($eventIds === []) {
            return;
        }
        $placeholders = implode(',', array_fill(0, count($eventIds), '?'));
        $this->executeUpdateQuery(
            "UPDATE events SET description = ? WHERE id IN ($placeholders)",
            's' . str_repeat('i', count($eventIds)),
            [$description, ...$eventIds]
        );
    }

    /**
     * Sets one detail of several tournaments in one statement (admin list "Ändern"). Only these columns are allowed.
     *
     * @param int[] $eventIds
     */
    public function setDetail(array $eventIds, string $column, string|int|null $value): void
    {
        $columns = ['description' => 's', 'start_time' => 's', 'location' => 's', 'handicap_relevant' => 'i'];
        if ($eventIds === [] || !isset($columns[$column])) {
            throw new \InvalidArgumentException("Not a bulk-editable column: {$column}");
        }
        $placeholders = implode(',', array_fill(0, count($eventIds), '?'));
        $this->executeUpdateQuery(
            "UPDATE events SET {$column} = ? WHERE id IN ($placeholders)",
            $columns[$column] . str_repeat('i', count($eventIds)),
            [$value, ...$eventIds]
        );
    }

    /**
     * How many of these ids are tournaments.
     *
     * @param int[] $eventIds
     */
    public function countExisting(array $eventIds): int
    {
        if ($eventIds === []) {
            return 0;
        }
        $placeholders = implode(',', array_fill(0, count($eventIds), '?'));
        return (int) $this->fetchSingleValue(
            "SELECT COUNT(*) FROM events WHERE id IN ($placeholders)",
            str_repeat('i', count($eventIds)),
            $eventIds
        );
    }

    /** Start, golf course and "Vorgabewirksam" (kept apart from add()/update(), like the carts). */
    public function setFacts(int $eventId, ?string $startTime, ?string $location, bool $handicapRelevant): void
    {
        $this->executeUpdateQuery(
            "UPDATE events SET start_time = ?, location = ?, handicap_relevant = ? WHERE id = ?",
            "ssii",
            [$startTime, $location, $handicapRelevant ? 1 : 0, $eventId]
        );
    }

    /**
     * Months (YYYY-MM) that have at least one entry between the two dates (inclusive), oldest first – for the month strip
     * of the calendar on phones.
     *
     * @return list<string>
     */
    public function monthsWithEntries(string $from, string $to): array
    {
        return $this->fetchMappedRows(
            "SELECT DISTINCT DATE_FORMAT(date, '%Y-%m') AS m FROM events WHERE date BETWEEN ? AND ? ORDER BY m",
            'ss',
            [$from, $to],
            fn(array $row): string => (string) $row['m'],
        );
    }

    /** Cart limit of a tournament; null = it offers none. */
    public function setCarts(int $eventId, ?int $carts): void
    {
        $this->executeUpdateQuery("UPDATE events SET carts = ? WHERE id = ?", "ii", [$carts, $eventId]);
    }

    /**
     * Gives the member a cart or takes it back. Taking one only succeeds while one is left (and never
     * when the tournament offers none); keeping the own cart always does. Returns whether the
     * member holds a cart afterwards as asked.
     */
    public function setCart(int $eventId, int $userId, bool $cart): bool
    {
        if (!$cart) {
            $this->executeUpdateQuery("UPDATE event_users SET cart = 0 WHERE eventId = ? AND userId = ?", "ii", [$eventId, $userId]);
            return true;
        }
        // One statement, so two members cannot take the last cart at the same time
        // (the derived table lets MariaDB count the table it updates)
        $this->executeUpdateQuery(
            "UPDATE event_users SET cart = 1
             WHERE eventId = ? AND userId = ? AND cart = 0
               AND (SELECT carts FROM events WHERE id = ?) >
                   (SELECT n FROM (SELECT COUNT(*) AS n FROM event_users WHERE eventId = ? AND cart = 1) AS taken)",
            "iiii",
            [$eventId, $userId, $eventId, $eventId]
        );
        return (bool) $this->fetchSingleValue(
            "SELECT cart FROM event_users WHERE eventId = ? AND userId = ?",
            "ii",
            [$eventId, $userId]
        );
    }

    public function unregister(int $eventId, int $userId): void
    {
        $this->executeUpdateQuery(
            "DELETE FROM event_users WHERE eventId = ? AND userId = ?",
            "ii",
            [$eventId, $userId]
        );

        $this->fix($eventId);
    }

    public function isLocked(int $eventId): bool
    {
        return (bool) $this->fetchSingleValue(
            "SELECT (locked = 1 OR date < NOW() OR (registration_close IS NOT NULL AND registration_close < NOW())) as isLocked FROM events WHERE id = ?",
            "i",
            [$eventId]
        );
    }

    /** Tests and data fixes: set the registration time used for waitlist ordering. */
    public function setRegistrationTimestamp(int $eventId, int $userId, string $timestamp): void
    {
        $this->executeUpdateQuery(
            "UPDATE event_users SET timestamp = ? WHERE eventId = ? AND userId = ?",
            "sii",
            [$timestamp, $eventId, $userId]
        );
        $this->fix($eventId);
    }

    /** Waitlist promotion order (first = promoted first): Amigos by priority (none = last), else first come first served. */
    private static function promotionOrder(): string
    {
        return Flavor::waitlistByPriority()
            ? "u.prio IS NULL, u.prio ASC, eu_inner.timestamp ASC"
            : "eu_inner.timestamp ASC";
    }

    /** Demotion order when the capacity shrinks (first = demoted first): the reverse. */
    private static function demotionOrder(): string
    {
        return Flavor::waitlistByPriority()
            ? "u.prio IS NULL DESC, u.prio DESC, eu_inner.timestamp DESC"
            : "eu_inner.timestamp DESC";
    }

    private function fix(int $eventId): void
    {
        $available = $this->fetchSingleValue(
            "SELECT capacity - (SELECT count(*) FROM event_users WHERE state = 1 AND eventId = ?) FROM events WHERE id = ?",
            "ii",
            [$eventId, $eventId]
        ) ?? 0;

        if ($available > 0) {
            $this->executeUpdateQuery(
                "UPDATE event_users AS eu
                INNER JOIN (
                    SELECT eu_inner.id
                    FROM event_users AS eu_inner
                    INNER JOIN users AS u ON eu_inner.userId = u.id
                    WHERE eu_inner.state = 2 AND eu_inner.eventId = ?
                    ORDER BY " . self::promotionOrder() . "
                    LIMIT ?
                ) AS subquery ON eu.id = subquery.id
                SET eu.state = 1",
                "ii",
                [$eventId, $available]
            );
        } elseif ($available < 0) {
            $this->executeUpdateQuery(
                "UPDATE event_users AS eu
                INNER JOIN (
                    SELECT eu_inner.id
                    FROM event_users AS eu_inner
                    INNER JOIN users AS u ON eu_inner.userId = u.id
                    WHERE eu_inner.state = 1 AND eu_inner.eventId = ?
                    ORDER BY " . self::demotionOrder() . "
                    LIMIT ?
                ) AS subquery ON eu.id = subquery.id
                SET eu.state = 2",
                "ii",
                [$eventId, abs($available)]
            );
        }
    }

    /** @return Event[] */
    public function registeredEvents(int $userId): array
    {
        return $this->fetchEvents(
            self::QUERY_REGISTERED_EVENTS,
            'i',
            [$userId]
        );
    }

    /**
     * Fetch events without user context (for guests/unauthenticated views).
     * userId 0 will never match, so userState is always 0.
     *
     * @return Event[]
     */
    public function allForGuest(?DateTime $date = null): array
    {
        $query = self::QUERY_ALL_EVENTS;

        if ($date) {
            $query .= " AND MONTH(e.date) = ? AND YEAR(e.date) = ?";
            return $this->fetchEvents($query, 'iii', [0, (int) $date->format('m'), (int) $date->format('Y')]);
        }

        return $this->fetchEvents($query, 'i', [0]);
    }
}