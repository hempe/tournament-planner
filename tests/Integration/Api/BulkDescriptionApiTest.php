<?php

declare(strict_types=1);

namespace TP\Tests\Integration\Api;

use TP\Core\Flavor;
use TP\Models\DB;
use TP\Tests\Integration\IntegrationTestCase;

/** Admins set the description of several tournaments at once (admin tournament list). */
class BulkDescriptionApiTest extends IntegrationTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanDatabase();
    }

    private function cup(string $name, ?string $description = null): int
    {
        return DB::$events->add($name, '2099-06-01', 10, description: $description);
    }

    public function testReplacesTheDescriptionOfAllSelectedTournaments(): void
    {
        $a = $this->cup('A', 'Alt A');
        $b = $this->cup('B');
        $untouched = $this->cup('C', 'Bleibt');
        $this->apiLoginAs('admin', 'Admin123!');

        $response = $this->json('PUT', '/api/events/description', ['eventIds' => [$a, $b], 'description' => "  Neu\nZeile 2 "]);

        $this->assertSame(200, $response->statusCode);
        $this->assertSame("Neu\nZeile 2", DB::$events->get($a, 0)->description);
        $this->assertSame("Neu\nZeile 2", DB::$events->get($b, 0)->description);
        $this->assertSame('Bleibt', DB::$events->get($untouched, 0)->description);
        $byName = array_column($response->json(), 'description', 'name');
        $this->assertSame(['A' => "Neu\nZeile 2", 'B' => "Neu\nZeile 2", 'C' => 'Bleibt'], $byName);
    }

    public function testEmptyTextRemovesTheDescriptions(): void
    {
        $a = $this->cup('A', 'Alt');
        $this->apiLoginAs('admin', 'Admin123!');

        $response = $this->json('PUT', '/api/events/description', ['eventIds' => [$a], 'description' => '  ']);

        $this->assertSame(200, $response->statusCode);
        $this->assertNull(DB::$events->get($a, 0)->description);
    }

    public function testNothingChangesWhenATournamentIsUnknownOrNoneIsSelected(): void
    {
        $a = $this->cup('A', 'Alt');
        $this->apiLoginAs('admin', 'Admin123!');

        $unknown = $this->json('PUT', '/api/events/description', ['eventIds' => [$a, 999999], 'description' => 'Neu']);
        $this->assertSame(422, $unknown->statusCode);
        $this->assertSame('events.not_found', $unknown->json()['fields']['eventIds']['key']);
        $this->assertSame('Alt', DB::$events->get($a, 0)->description);

        $empty = $this->json('PUT', '/api/events/description', ['eventIds' => [], 'description' => 'Neu']);
        $this->assertSame(422, $empty->statusCode);
        $this->assertArrayHasKey('eventIds', $empty->json()['fields']);

        $notAList = $this->json('PUT', '/api/events/description', ['eventIds' => 'x', 'description' => 'Neu']);
        $this->assertSame(422, $notAList->statusCode);
    }

    public function testOnlyAdmins(): void
    {
        $a = $this->cup('A', 'Alt');
        DB::$users->create('jane', 'Pass123!', firstName: 'Jane', lastName: 'Doe');
        $this->apiLoginAs('jane', 'Pass123!');

        $this->assertSame(403, $this->json('PUT', '/api/events/description', ['eventIds' => [$a], 'description' => 'Neu'])->statusCode);
        $this->assertSame('Alt', DB::$events->get($a, 0)->description);
    }

    public function testListCarriesTheDescriptionOnlyWhenTheFlavourUsesDescriptions(): void
    {
        $this->cup('A', 'Text');
        $this->apiLoginAs('admin', 'Admin123!');
        $this->assertSame('Text', $this->json('GET', '/api/events')->json()[0]['description']);

        Flavor::override(['description' => false]);
        $this->assertNull($this->json('GET', '/api/events')->json()[0]['description']);
        $this->assertSame(404, $this->json('PUT', '/api/events/description', ['eventIds' => [1], 'description' => 'x'])->statusCode);
    }
}
