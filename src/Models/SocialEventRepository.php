<?php

declare(strict_types=1);

namespace TP\Models;

use DateTime;
use Exception;
use TP\Core\UserFacingException;

final class SocialEventRepository extends BaseRepository
{
    private const QUERY_SOCIAL_EVENT = "SELECT
                se.id,
                se.tournamentId,
                se.name,
                se.date,
                se.description,
                se.registration_close,
                (se.locked = 1 OR se.date < NOW() OR (se.registration_close IS NOT NULL AND se.registration_close < NOW())) AS isLocked,
                (SELECT SUM(st.capacity) FROM social_tables st WHERE st.socialEventId = se.id) AS totalCapacity,
                (SELECT COUNT(*) FROM social_registrations sr WHERE sr.socialEventId = se.id) AS registered,
                (SELECT COUNT(*) FROM social_registrations sr WHERE sr.socialEventId = se.id AND sr.userId = ?) AS userRegistered
            FROM social_events se";

    private function mapSocialEvent(array $row): SocialEvent
    {
        return new SocialEvent(
            (int) $row['id'],
            isset($row['tournamentId']) ? (int) $row['tournamentId'] : null,
            $row['name'],
            $row['date'],
            $row['description'] ?? null,
            $row['registration_close'] ?? null,
            (bool) $row['isLocked'],
            isset($row['totalCapacity']) ? (int) $row['totalCapacity'] : null,
            (int) $row['registered'],
            (int) $row['userRegistered'],
        );
    }

    public function get(int $id, int $userId): ?SocialEvent
    {
        $rows = $this->fetchMappedRows(
            self::QUERY_SOCIAL_EVENT . " WHERE se.id = ?",
            'ii',
            [$userId, $id],
            fn($row) => $this->mapSocialEvent($row)
        );
        return $rows[0] ?? null;
    }

    /** @return SocialEvent[] */
    public function all(?DateTime $date = null): array
    {
        $userId = User::id() ?? 0;
        $query = self::QUERY_SOCIAL_EVENT . " WHERE 1=1";
        $types = 'i';
        $params = [$userId];

        if ($date) {
            $query .= " AND MONTH(se.date) = ? AND YEAR(se.date) = ?";
            $types .= 'ii';
            $params[] = (int) $date->format('m');
            $params[] = (int) $date->format('Y');
        }

        return $this->fetchMappedRows($query, $types, $params, fn($row) => $this->mapSocialEvent($row));
    }

    /** @return SocialEvent[] */
    public function allForGuest(?DateTime $date = null): array
    {
        $query = self::QUERY_SOCIAL_EVENT . " WHERE 1=1";
        $types = 'i';
        $params = [0];

        if ($date) {
            $query .= " AND MONTH(se.date) = ? AND YEAR(se.date) = ?";
            $types .= 'ii';
            $params[] = (int) $date->format('m');
            $params[] = (int) $date->format('Y');
        }

        return $this->fetchMappedRows($query, $types, $params, fn($row) => $this->mapSocialEvent($row));
    }

    public function getForTournament(int $tournamentId): ?SocialEvent
    {
        $userId = User::id() ?? 0;
        $rows = $this->fetchMappedRows(
            self::QUERY_SOCIAL_EVENT . " WHERE se.tournamentId = ?",
            'ii',
            [$userId, $tournamentId],
            fn($row) => $this->mapSocialEvent($row)
        );
        return $rows[0] ?? null;
    }

    public function add(
        string $name,
        string $date,
        ?int $tournamentId = null,
        ?string $description = null,
        ?string $registrationClose = null,
        string $menus = '',
        string $tables = '',
        string $starters = '',
    ): int {
        $now = (new DateTime())->format('Y-m-d H:i:s');
        $this->executeUpdateQuery(
            "INSERT INTO social_events (tournamentId, name, date, description, registration_close, locked, timestamp) VALUES (?, ?, ?, ?, ?, 0, ?)",
            'isssss',
            [$tournamentId, $name, $date, $description, $registrationClose, $now]
        );

        $id = (int) $this->fetchSingleValue("SELECT LAST_INSERT_ID()", "", []);
        if (!$id) {
            throw new Exception("Failed to create social event");
        }

        $this->setMenus($id, $menus);
        $this->setMenus($id, $starters, 'starter');
        $this->setTables($id, $tables);

        return $id;
    }

    public function update(
        int $id,
        string $name,
        string $date,
        ?string $description = null,
        ?string $registrationClose = null,
        string $menus = '',
        string $tables = '',
        string $starters = '',
    ): void {
        $this->executeUpdateQuery(
            "UPDATE social_events SET name = ?, date = ?, description = ?, registration_close = ? WHERE id = ?",
            'ssssi',
            [$name, $date, $description, $registrationClose, $id]
        );
        $this->setMenus($id, $menus);
        $this->setMenus($id, $starters, 'starter');
        $this->setTables($id, $tables);
    }

    public function delete(int $id): void
    {
        // Registrations first: social_registrations.menuId references social_menus without an
        // ON DELETE rule, so letting the cascade remove menus and registrations together fails.
        $this->executeUpdateQuery("DELETE FROM social_registrations WHERE socialEventId = ?", 'i', [$id]);
        $this->executeUpdateQuery("DELETE FROM social_events WHERE id = ?", 'i', [$id]);
    }

    public function lock(int $id): void
    {
        $this->executeUpdateQuery("UPDATE social_events SET locked = 1 WHERE id = ?", 'i', [$id]);
    }

    public function unlock(int $id): void
    {
        $this->executeUpdateQuery("UPDATE social_events SET locked = 0 WHERE id = ?", 'i', [$id]);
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
            "SELECT DISTINCT DATE_FORMAT(date, '%Y-%m') AS m FROM social_events WHERE date BETWEEN ? AND ? ORDER BY m",
            'ss',
            [$from, $to],
            fn(array $row): string => (string) $row['m'],
        );
    }

    public function isLocked(int $id): bool
    {
        return (bool) $this->fetchSingleValue(
            "SELECT (locked = 1 OR date < NOW() OR (registration_close IS NOT NULL AND registration_close < NOW())) FROM social_events WHERE id = ?",
            'i',
            [$id]
        );
    }

    /**
     * Main dishes (or with $course 'starter' the starters) of the social event, in the admin's order.
     *
     * @return SocialMenu[]
     */
    public function menus(int $socialEventId, string $course = 'main'): array
    {
        return $this->fetchMappedRows(
            "SELECT id, socialEventId, name, course FROM social_menus WHERE socialEventId = ? AND course = ? ORDER BY id",
            'is',
            [$socialEventId, $course],
            fn($row) => new SocialMenu((int) $row['id'], (int) $row['socialEventId'], $row['name'], $row['course'])
        );
    }

    /** @return SocialMenu[] */
    public function starters(int $socialEventId): array
    {
        return $this->menus($socialEventId, 'starter');
    }

    /** @return SocialTable[] */
    public function tables(int $socialEventId): array
    {
        return $this->fetchMappedRows(
            "SELECT st.id, st.socialEventId, st.number, st.capacity,
                COALESCE((SELECT COUNT(*) FROM social_registrations sr WHERE sr.tableId = st.id), 0) AS registered
             FROM social_tables st WHERE st.socialEventId = ? ORDER BY st.number",
            'i',
            [$socialEventId],
            fn($row) => new SocialTable(
                (int) $row['id'],
                (int) $row['socialEventId'],
                (int) $row['number'],
                (int) $row['capacity'],
                (int) $row['registered'],
            )
        );
    }

    /** @return SocialRegistration[] */
    public function registrations(int $socialEventId): array
    {
        return $this->fetchMappedRows(
            "SELECT sr.id, sr.socialEventId, sr.userId, sr.firstName, sr.lastName, sr.email,
                sr.tableId, st.number AS tableNumber,
                sr.menuId, sm.name AS menuName,
                sr.starterId, ss.name AS starterName,
                sr.timestamp, sr.guestOfUserId,
                u.first_name AS userFirstName, u.last_name AS userLastName, u.username,
                h.first_name AS hostFirstName, h.last_name AS hostLastName, h.username AS hostUsername
             FROM social_registrations sr
             LEFT JOIN social_tables st ON sr.tableId = st.id
             LEFT JOIN social_menus sm ON sr.menuId = sm.id
             LEFT JOIN social_menus ss ON sr.starterId = ss.id
             LEFT JOIN users u ON sr.userId = u.id
             LEFT JOIN users h ON sr.guestOfUserId = h.id
             WHERE sr.socialEventId = ?
             ORDER BY st.number IS NULL, st.number, sr.timestamp",
            'i',
            [$socialEventId],
            fn($row) => new SocialRegistration(
                (int) $row['id'],
                (int) $row['socialEventId'],
                isset($row['userId']) ? (int) $row['userId'] : null,
                $row['userId'] !== null ? ($row['userFirstName'] ?? $row['username']) : $row['firstName'],
                $row['userId'] !== null ? ($row['userLastName'] ?? null) : $row['lastName'],
                $row['userId'] !== null ? null : $row['email'],
                isset($row['tableId']) ? (int) $row['tableId'] : null,
                isset($row['tableNumber']) ? (int) $row['tableNumber'] : null,
                isset($row['menuId']) ? (int) $row['menuId'] : null,
                $row['menuName'] ?? null,
                $row['timestamp'],
                isset($row['guestOfUserId']) ? (int) $row['guestOfUserId'] : null,
                isset($row['guestOfUserId'])
                    ? ($row['hostFirstName'] !== null ? trim($row['hostFirstName'] . ' ' . $row['hostLastName']) : $row['hostUsername'])
                    : null,
                isset($row['starterId']) ? (int) $row['starterId'] : null,
                $row['starterName'] ?? null,
            )
        );
    }

    /**
     * Guests a member brought to this social event.
     *
     * @return SocialRegistration[]
     */
    public function guestsOf(int $socialEventId, int $userId): array
    {
        return array_values(array_filter(
            $this->registrations($socialEventId),
            fn(SocialRegistration $r) => $r->guestOfUserId === $userId
        ));
    }

    public function getUserRegistration(int $socialEventId, int $userId): ?SocialRegistration
    {
        $rows = $this->fetchMappedRows(
            "SELECT sr.id, sr.socialEventId, sr.userId, sr.firstName, sr.lastName, sr.email,
                sr.tableId, st.number AS tableNumber,
                sr.menuId, sm.name AS menuName,
                sr.starterId, ss.name AS starterName,
                sr.timestamp,
                u.first_name AS userFirstName, u.last_name AS userLastName, u.username
             FROM social_registrations sr
             LEFT JOIN social_tables st ON sr.tableId = st.id
             LEFT JOIN social_menus sm ON sr.menuId = sm.id
             LEFT JOIN social_menus ss ON sr.starterId = ss.id
             LEFT JOIN users u ON sr.userId = u.id
             WHERE sr.socialEventId = ? AND sr.userId = ?",
            'ii',
            [$socialEventId, $userId],
            fn($row) => new SocialRegistration(
                (int) $row['id'],
                (int) $row['socialEventId'],
                (int) $row['userId'],
                $row['userFirstName'] ?? $row['username'],
                $row['userLastName'] ?? null,
                null,
                isset($row['tableId']) ? (int) $row['tableId'] : null,
                isset($row['tableNumber']) ? (int) $row['tableNumber'] : null,
                isset($row['menuId']) ? (int) $row['menuId'] : null,
                $row['menuName'] ?? null,
                $row['timestamp'],
                starterId: isset($row['starterId']) ? (int) $row['starterId'] : null,
                starterName: $row['starterName'] ?? null,
            )
        );
        return $rows[0] ?? null;
    }

    public function register(int $socialEventId, int $userId, ?int $menuId, ?int $tableId, ?int $starterId = null): void
    {
        $this->executeUpdateQuery(
            "INSERT INTO social_registrations (socialEventId, userId, menuId, tableId, starterId) VALUES (?, ?, ?, ?, ?)",
            'iiiii',
            [$socialEventId, $userId, $menuId, $tableId, $starterId]
        );
    }

    public function updateRegistration(int $registrationId, ?int $menuId, ?int $tableId, ?int $starterId = null): void
    {
        $this->executeUpdateQuery(
            "UPDATE social_registrations SET menuId = ?, tableId = ?, starterId = ? WHERE id = ?",
            'iiii',
            [$menuId, $tableId, $starterId, $registrationId]
        );
    }

    /**
     * Members not yet registered for this social event (for the admin's "add member").
     *
     * @return User[]
     */
    public function availableUsers(int $socialEventId): array
    {
        return $this->fetchMappedRows(
            "SELECT u.id, u.username, u.admin, u.first_name, u.last_name FROM users AS u
             WHERE u.id NOT IN (SELECT r.userId FROM social_registrations AS r WHERE r.socialEventId = ? AND r.userId IS NOT NULL)
             ORDER BY u.last_name, u.first_name",
            'i',
            [$socialEventId],
            fn($row) => new User((int) $row['id'], $row['username'], (bool) $row['admin'], firstName: $row['first_name'] ?? null, lastName: $row['last_name'] ?? null)
        );
    }

    /** @param ?int $guestOfUserId the member who brings the guest, null for a guest registering on their own */
    public function registerGuest(
        int $socialEventId,
        string $firstName,
        string $lastName,
        string $email,
        ?int $menuId,
        ?int $tableId,
        ?int $guestOfUserId = null,
        ?int $starterId = null,
    ): void {
        $this->executeUpdateQuery(
            "INSERT INTO social_registrations (socialEventId, firstName, lastName, email, menuId, tableId, guestOfUserId, starterId) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            'isssiiii',
            [$socialEventId, $firstName, $lastName, $email, $menuId, $tableId, $guestOfUserId, $starterId]
        );
    }

    /** Removes the member's registration and the guests they brought. */
    public function unregister(int $socialEventId, int $userId): void
    {
        $this->executeUpdateQuery(
            "DELETE FROM social_registrations WHERE socialEventId = ? AND (userId = ? OR guestOfUserId = ?)",
            'iii',
            [$socialEventId, $userId, $userId]
        );
    }

    /** Removes one registration; for a member's registration also the guests they brought. */
    public function deleteRegistration(int $registrationId): void
    {
        $row = $this->fetchMappedRows(
            "SELECT socialEventId, userId FROM social_registrations WHERE id = ?",
            'i',
            [$registrationId],
            fn($r) => $r
        )[0] ?? null;
        if ($row !== null && $row['userId'] !== null) {
            $this->unregister((int) $row['socialEventId'], (int) $row['userId']);
            return;
        }
        $this->executeUpdateQuery(
            "DELETE FROM social_registrations WHERE id = ?",
            'i',
            [$registrationId]
        );
    }

    public function isFull(int $socialEventId): bool
    {
        $tableCount = (int) $this->fetchSingleValue(
            "SELECT COUNT(*) FROM social_tables WHERE socialEventId = ?",
            'i',
            [$socialEventId]
        );
        if ($tableCount === 0) {
            return false;
        }
        $available = (int) $this->fetchSingleValue(
            "SELECT (SELECT SUM(capacity) FROM social_tables WHERE socialEventId = ?)
                  - (SELECT COUNT(*) FROM social_registrations WHERE socialEventId = ?)",
            'ii',
            [$socialEventId, $socialEventId]
        );
        return $available <= 0;
    }

    public function isTableFull(int $tableId): bool
    {
        $available = (int) $this->fetchSingleValue(
            "SELECT capacity - (SELECT COUNT(*) FROM social_registrations WHERE tableId = ?)
             FROM social_tables WHERE id = ?",
            'ii',
            [$tableId, $tableId]
        );
        return $available <= 0;
    }

    public function menuBelongsToEvent(int $menuId, int $socialEventId, string $course = 'main'): bool
    {
        return (bool) $this->fetchSingleValue(
            "SELECT COUNT(*) FROM social_menus WHERE id = ? AND socialEventId = ? AND course = ?",
            'iis',
            [$menuId, $socialEventId, $course]
        );
    }

    public function tableBelongsToEvent(int $tableId, int $socialEventId): bool
    {
        return (bool) $this->fetchSingleValue(
            "SELECT COUNT(*) FROM social_tables WHERE id = ? AND socialEventId = ?",
            'ii',
            [$tableId, $socialEventId]
        );
    }

    public function getMenusAsString(int $socialEventId): string
    {
        $menus = $this->menus($socialEventId);
        return implode(', ', array_map(fn($m) => $m->name, $menus));
    }

    public function getStartersAsString(int $socialEventId): string
    {
        return implode(', ', array_map(fn($m) => $m->name, $this->starters($socialEventId)));
    }

    public function getTablesAsString(int $socialEventId): string
    {
        $tables = $this->tables($socialEventId);
        return implode(', ', array_map(fn($t) => (string) $t->capacity, $tables));
    }

    /** Main dishes ($course 'main') or starters ('starter') from the admin's comma-separated list. */
    private function setMenus(int $socialEventId, string $menus, string $course = 'main'): void
    {
        $newNames = array_values(array_filter(array_map('trim', explode(',', $menus))));
        $column = $course === 'starter' ? 'starterId' : 'menuId';

        $existing = $this->fetchMappedRows(
            "SELECT id, name FROM social_menus WHERE socialEventId = ? AND course = ?",
            'is',
            [$socialEventId, $course],
            fn($row) => ['id' => (int) $row['id'], 'name' => $row['name']]
        );

        $toDelete = array_filter($existing, fn($m) => !in_array($m['name'], $newNames, true));
        foreach ($toDelete as $menu) {
            $count = (int) $this->fetchSingleValue(
                "SELECT COUNT(*) FROM social_registrations WHERE $column = ?",
                'i',
                [$menu['id']]
            );
            if ($count > 0) {
                throw new UserFacingException($course === 'starter' ? 'social_events.starter_in_use' : 'social_events.menu_in_use', ['menu' => $menu['name'], 'count' => $count]);
            }
            $this->executeUpdateQuery("DELETE FROM social_menus WHERE id = ?", 'i', [$menu['id']]);
        }

        $existingNames = array_column($existing, 'name');
        foreach ($newNames as $name) {
            if (!in_array($name, $existingNames, true)) {
                $this->executeUpdateQuery(
                    "INSERT INTO social_menus (socialEventId, name, course) VALUES (?, ?, ?)",
                    'iss',
                    [$socialEventId, $name, $course]
                );
            }
        }
    }

    private function setTables(int $socialEventId, string $tables): void
    {
        $newCapacities = [];
        foreach (array_filter(array_map('trim', explode(',', $tables))) as $cap) {
            if (is_numeric($cap) && (int) $cap > 0) {
                $newCapacities[] = (int) $cap;
            }
        }

        $existing = $this->fetchMappedRows(
            "SELECT st.id, st.number, st.capacity,
                COALESCE((SELECT COUNT(*) FROM social_registrations sr WHERE sr.tableId = st.id), 0) AS registered
             FROM social_tables st WHERE st.socialEventId = ? ORDER BY st.number",
            'i',
            [$socialEventId],
            fn($row) => [
                'id'         => (int) $row['id'],
                'number'     => (int) $row['number'],
                'capacity'   => (int) $row['capacity'],
                'registered' => (int) $row['registered'],
            ]
        );

        $existingByNumber = [];
        foreach ($existing as $t) {
            $existingByNumber[$t['number']] = $t;
        }

        $newCount = count($newCapacities);
        foreach ($existingByNumber as $number => $table) {
            if ($number > $newCount) {
                if ($table['registered'] > 0) {
                    throw new UserFacingException('social_events.table_in_use', ['number' => $number, 'count' => $table['registered']]);
                }
                $this->executeUpdateQuery("DELETE FROM social_tables WHERE id = ?", 'i', [$table['id']]);
            }
        }

        foreach ($newCapacities as $index => $capacity) {
            $number = $index + 1;
            if (isset($existingByNumber[$number])) {
                $table = $existingByNumber[$number];
                if ($capacity < $table['registered']) {
                    throw new UserFacingException('social_events.table_capacity_too_low', [
                        'number'     => $number,
                        'registered' => $table['registered'],
                        'capacity'   => $capacity,
                    ]);
                }
                if ($capacity !== $table['capacity']) {
                    $this->executeUpdateQuery(
                        "UPDATE social_tables SET capacity = ? WHERE id = ?",
                        'ii',
                        [$capacity, $table['id']]
                    );
                }
            } else {
                $this->executeUpdateQuery(
                    "INSERT INTO social_tables (socialEventId, number, capacity) VALUES (?, ?, ?)",
                    'iii',
                    [$socialEventId, $number, $capacity]
                );
            }
        }
    }
}
