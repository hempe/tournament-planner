<?php

declare(strict_types=1);

namespace TP\Tests\Integration\Api;

use TP\Models\DB;
use TP\Tests\Integration\IntegrationTestCase;

/** Start, golf course and "Vorgabewirksam" as fields instead of description text. */
class EventFactsApiTest extends IntegrationTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanDatabase();
        $this->apiLoginAs('admin', 'Admin123!');
    }

    private function body(array $override = []): array
    {
        return $override + ['name' => 'Copa', 'date' => '2099-06-01', 'capacity' => 40, 'mixed' => true];
    }

    public function testCreateStoresTheFactsAndEveryViewShowsThem(): void
    {
        $created = $this->json('POST', '/api/events', $this->body([
            'startTime' => ' 9:16–9:48 und 11:32–11:48 ', 'location' => 'Golfplatz Meloneras', 'handicapRelevant' => false,
        ]));

        $this->assertSame(200, $created->statusCode);
        $admin = $created->json();
        $this->assertSame('9:16–9:48 und 11:32–11:48', $admin['startTime']);
        $this->assertSame('Golfplatz Meloneras', $admin['location']);
        $this->assertFalse($admin['handicapRelevant']);

        $id = $admin['event']['id'];
        $member = $this->json('GET', "/api/events/{$id}")->json();
        $this->assertSame('Golfplatz Meloneras', $member['location']);
        $this->assertFalse($member['handicapRelevant']);

        $guest = $this->json('GET', "/api/events/{$id}/guest-info")->json();
        $this->assertSame('9:16–9:48 und 11:32–11:48', $guest['startTime']);
    }

    public function testWithoutTheFieldsTheTournamentCountsForTheHandicapAndHasNoStartOrPlace(): void
    {
        $admin = $this->json('POST', '/api/events', $this->body())->json();

        $this->assertNull($admin['startTime']);
        $this->assertNull($admin['location']);
        $this->assertTrue($admin['handicapRelevant']);
    }

    public function testUpdateChangesAndClearsTheFacts(): void
    {
        $id = $this->json('POST', '/api/events', $this->body(['startTime' => '9:32', 'location' => 'Salobre']))->json()['event']['id'];

        $updated = $this->json('PUT', "/api/events/{$id}", [
            'name' => 'Copa', 'capacity' => 40, 'mixed' => true, 'startTime' => '', 'location' => 'Anfi Tauro', 'handicapRelevant' => false,
        ])->json();

        $this->assertNull($updated['startTime']);
        $this->assertSame('Anfi Tauro', $updated['location']);
        $this->assertFalse($updated['handicapRelevant']);
    }

    public function testTooLongTextIsAFieldError(): void
    {
        $response = $this->json('POST', '/api/events', $this->body(['startTime' => str_repeat('9', 101), 'location' => str_repeat('x', 256)]));

        $this->assertSame(422, $response->statusCode);
        $fields = $response->json()['fields'];
        $this->assertSame(['key' => 'validation.max', 'params' => ['max' => 100]], $fields['startTime']);
        $this->assertSame(['key' => 'validation.max', 'params' => ['max' => 255]], $fields['location']);
    }

    public function testBulkCreateCarriesTheFactsFromThePreview(): void
    {
        $preview = $this->json('POST', '/api/events/bulk/preview', [
            'startDate' => '2099-06-01', 'endDate' => '2099-06-14', 'dayOfWeek' => 4, 'name' => 'Damen und Herrentag', 'capacity' => 80,
            'mixed' => true, 'startTime' => '9:00', 'location' => 'El Faro', 'handicapRelevant' => false,
        ])->json();
        $this->assertSame('9:00', $preview['events'][0]['startTime']);
        $this->assertFalse($preview['events'][0]['handicapRelevant']);

        $this->assertSame(['created' => 2], $this->json('POST', '/api/events/bulk', $preview)->json());

        foreach (DB::$events->all() as $event) {
            $this->assertSame('9:00', $event->startTime);
            $this->assertSame('El Faro', $event->location);
            $this->assertFalse($event->handicapRelevant);
        }
    }

    public function testBulkItemsWithoutTheFlagCountForTheHandicap(): void
    {
        $this->json('POST', '/api/events/bulk', ['events' => [
            ['name' => 'Alt', 'date' => '2099-06-01', 'capacity' => 10],
        ]]);

        $events = DB::$events->all();
        $this->assertCount(1, $events);
        $this->assertTrue($events[0]->handicapRelevant);
        $this->assertNull($events[0]->startTime);
    }

    public function testExistingRowsBecomeHandicapRelevantWithTheMigration(): void
    {
        $conn = DB::getConnection();
        $conn->query("INSERT INTO events (name, date, capacity, locked, mixed, timestamp) VALUES ('Old', '2099-06-01', 10, 0, 1, NOW())");

        $row = $conn->query("SELECT handicap_relevant, start_time, location FROM events WHERE name = 'Old'")->fetch_assoc();

        $this->assertSame(1, (int) $row['handicap_relevant']);
        $this->assertNull($row['start_time']);
        $this->assertNull($row['location']);
    }
}
