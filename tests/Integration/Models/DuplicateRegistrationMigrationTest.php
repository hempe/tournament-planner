<?php

declare(strict_types=1);

namespace TP\Tests\Integration\Models;

use TP\Models\DB;
use TP\Tests\Integration\IntegrationTestCase;

/**
 * The old Amigos app had no unique key on event_users, so a reload or double click could register a member
 * twice. init.sql must clean that up (keeping the earliest registration) before it adds the key, otherwise
 * the cut-over stops with "Duplicate entry".
 */
class DuplicateRegistrationMigrationTest extends IntegrationTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanDatabase();
    }

    protected function tearDown(): void
    {
        // Leave the key in place for the other tests even if an assertion failed
        $conn = DB::getConnection();
        $conn->query('DELETE FROM event_users');
        $conn->query('ALTER TABLE event_users ADD UNIQUE KEY IF NOT EXISTS unique_user_event (userId, eventId)');
        parent::tearDown();
    }

    public function testInitSqlRemovesLaterDuplicatesAndAddsTheKey(): void
    {
        $conn = DB::getConnection();
        $jane = DB::$users->create('jane', 'Pass123!', firstName: 'Jane', lastName: 'Doe');
        $bob = DB::$users->create('bob', 'Pass123!', firstName: 'Bob', lastName: 'B');
        $cup = DB::$events->add('Cup', '2099-06-01', 10);
        $other = DB::$events->add('Other', '2099-06-08', 10);

        // An old Amigos database: no key, Jane registered three times for the cup (reload / double click)
        // (like the export: a plain index for the user foreign key, no unique key)
        $conn->query('ALTER TABLE event_users ADD INDEX IF NOT EXISTS FK_EVENT_USERS (userId)');
        $conn->query('ALTER TABLE event_users DROP INDEX unique_user_event');
        $insert = $conn->prepare('INSERT INTO event_users (userId, eventId, comment, state, timestamp) VALUES (?, ?, ?, 1, ?)');
        foreach (
            [
                [$jane, $cup, 'zuerst', '2099-01-01 10:00:00'],
                [$jane, $cup, 'doppelt', '2099-01-01 10:00:05'],
                [$jane, $cup, 'dreifach', '2099-01-01 10:00:09'],
                [$bob, $cup, '', '2099-01-01 11:00:00'],
                [$jane, $other, '', '2099-01-01 12:00:00'],
            ] as [$user, $event, $comment, $at]
        ) {
            $insert->bind_param('iiss', $user, $event, $comment, $at);
            $insert->execute();
        }
        $insert->close();

        self::runSchema($conn);
        self::runSchema($conn); // safe to run again

        $rows = $conn->query('SELECT userId, eventId, comment FROM event_users ORDER BY id')->fetch_all(MYSQLI_ASSOC);
        $this->assertSame(
            [
                ['userId' => (string) $jane, 'eventId' => (string) $cup, 'comment' => 'zuerst'],
                ['userId' => (string) $bob, 'eventId' => (string) $cup, 'comment' => ''],
                ['userId' => (string) $jane, 'eventId' => (string) $other, 'comment' => ''],
            ],
            array_map(fn($r) => array_map('strval', $r), $rows)
        );
        $key = $conn->query("SHOW INDEX FROM event_users WHERE Key_name = 'unique_user_event'")->num_rows;
        $this->assertSame(2, $key, 'unique key on (userId, eventId) is back');
    }
}
