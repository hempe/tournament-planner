<?php

declare(strict_types=1);

namespace TP\Tests\Integration\Api;

use TP\Core\Flavor;
use TP\Models\DB;
use TP\Tests\Integration\IntegrationTestCase;

/** Admin list "Ändern": one detail (description, start, course, "Vorgabewirksam") of several tournaments at once. */
class BulkDetailsApiTest extends IntegrationTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanDatabase();
        $this->apiLoginAs('admin', 'Admin123!');
    }

    protected function tearDown(): void
    {
        Flavor::reset();
        parent::tearDown();
    }

    private function cup(string $name, ?string $start = null, ?string $location = null): int
    {
        $id = DB::$events->add($name, '2099-06-01', 10, description: 'Alt');
        DB::$events->setFacts($id, $start, $location, true);
        return $id;
    }

    public function testSetsTheStartOfTheSelectedTournamentsOnly(): void
    {
        $a = $this->cup('A', '9:16');
        $b = $this->cup('B', '9:16');
        $untouched = $this->cup('C', '10:00');

        $response = $this->json('PUT', '/api/events/details', ['eventIds' => [$a, $b], 'field' => 'startTime', 'value' => ' 9:16, 9:24 / 11:32 ']);

        $this->assertSame(200, $response->statusCode);
        $this->assertSame('9:16, 9:24 / 11:32', DB::$events->get($a, 0)->startTime);
        $this->assertSame('9:16, 9:24 / 11:32', DB::$events->get($b, 0)->startTime);
        $this->assertSame('10:00', DB::$events->get($untouched, 0)->startTime);
        // the list comes back with the new values (the page shows them without reloading)
        $this->assertSame(['A' => '9:16, 9:24 / 11:32', 'B' => '9:16, 9:24 / 11:32', 'C' => '10:00'], array_column($response->json(), 'startTime', 'name'));
        // other details stay as they were
        $this->assertSame('Alt', DB::$events->get($a, 0)->description);
    }

    public function testEmptyTextRemovesTheValue(): void
    {
        $a = $this->cup('A', '9:16', 'Meloneras');

        $this->json('PUT', '/api/events/details', ['eventIds' => [$a], 'field' => 'location', 'value' => '  ']);

        $this->assertNull(DB::$events->get($a, 0)->location);
        $this->assertSame('9:16', DB::$events->get($a, 0)->startTime);
    }

    public function testDescriptionAlsoWorksThroughTheGeneralRoute(): void
    {
        $a = $this->cup('A');

        $this->json('PUT', '/api/events/details', ['eventIds' => [$a], 'field' => 'description', 'value' => "Neu\nZeile 2"]);

        $this->assertSame("Neu\nZeile 2", DB::$events->get($a, 0)->description);
    }

    public function testHandicapRelevantIsAYesNoFlag(): void
    {
        $a = $this->cup('A');

        $this->json('PUT', '/api/events/details', ['eventIds' => [$a], 'field' => 'handicapRelevant', 'flag' => false]);
        $this->assertFalse(DB::$events->get($a, 0)->handicapRelevant);

        $missing = $this->json('PUT', '/api/events/details', ['eventIds' => [$a], 'field' => 'handicapRelevant', 'value' => 'ja']);
        $this->assertSame(422, $missing->statusCode);
        $this->assertArrayHasKey('flag', $missing->json()['fields']);
        $this->assertFalse(DB::$events->get($a, 0)->handicapRelevant);
    }

    public function testUnknownFieldTooLongTextAndUnknownTournamentChangeNothing(): void
    {
        $a = $this->cup('A', '9:16');

        $field = $this->json('PUT', '/api/events/details', ['eventIds' => [$a], 'field' => 'name', 'value' => 'Hack']);
        $this->assertSame(422, $field->statusCode);
        $this->assertArrayHasKey('field', $field->json()['fields']);

        $long = $this->json('PUT', '/api/events/details', ['eventIds' => [$a], 'field' => 'startTime', 'value' => str_repeat('9', 101)]);
        $this->assertSame(['key' => 'validation.max', 'params' => ['max' => 100]], $long->json()['fields']['value']);

        $unknown = $this->json('PUT', '/api/events/details', ['eventIds' => [$a, 999999], 'field' => 'startTime', 'value' => '8:00']);
        $this->assertSame('events.not_found', $unknown->json()['fields']['eventIds']['key']);

        $none = $this->json('PUT', '/api/events/details', ['eventIds' => [], 'field' => 'startTime', 'value' => '8:00']);
        $this->assertSame(422, $none->statusCode);

        $this->assertSame('9:16', DB::$events->get($a, 0)->startTime);
    }

    public function testFieldsOfSwitchedOffFeaturesAreRejected(): void
    {
        $a = $this->cup('A', '9:16');
        Flavor::override(['eventFacts' => false]);

        $response = $this->json('PUT', '/api/events/details', ['eventIds' => [$a], 'field' => 'startTime', 'value' => '8:00']);

        $this->assertSame(422, $response->statusCode);
        $this->assertSame('9:16', DB::$events->get($a, 0)->startTime);
    }

    public function testMembersMayNotChangeDetails(): void
    {
        $a = $this->cup('A', '9:16');
        DB::$users->create('jane', 'Pass123!');
        $this->apiLoginAs('jane', 'Pass123!');

        $this->assertSame(403, $this->json('PUT', '/api/events/details', ['eventIds' => [$a], 'field' => 'startTime', 'value' => '8:00'])->statusCode);
        $this->assertSame('9:16', DB::$events->get($a, 0)->startTime);
    }

    public function testTheListCarriesStartCourseAndHandicapForEveryTournament(): void
    {
        $this->cup('A', '9:32', 'Meloneras');

        $row = $this->json('GET', '/api/events')->json()[0];

        $this->assertSame('9:32', $row['startTime']);
        $this->assertSame('Meloneras', $row['location']);
        $this->assertTrue($row['handicapRelevant']);
    }
}
