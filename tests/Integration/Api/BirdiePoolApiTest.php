<?php

declare(strict_types=1);

namespace TP\Tests\Integration\Api;

use TP\Core\Flavor;
use TP\Models\DB;
use TP\Tests\Integration\IntegrationTestCase;

/**
 * Birdie pool (El Faro): a tournament names the holes that count (par 3 / 4 / 5, rotating from one pool tournament to
 * the next); members and guests join optionally, members change it until the lock, admins at any time.
 */
class BirdiePoolApiTest extends IntegrationTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanDatabase();
    }

    private function tournament(?int $par = 4, string $date = '2099-06-04'): int
    {
        $id = DB::$events->add('Herrentag', $date, 10);
        DB::$events->setBirdiePar($id, $par);
        return $id;
    }

    private function member(): int
    {
        return DB::$users->create('jane', 'Pass123!', firstName: 'Jane', lastName: 'Doe');
    }

    private function eventBody(array $override = []): array
    {
        return $override + ['name' => 'Herrentag', 'date' => '2099-06-04', 'capacity' => 10, 'mixed' => true,
            'description' => null, 'priceMembers' => null, 'priceGuests' => null, 'registrationClose' => null];
    }

    public function testAdminSetsTheHolesOnCreateAndUpdate(): void
    {
        $this->apiLoginAs('admin', 'Admin123!');

        $created = $this->json('POST', '/api/events', $this->eventBody(['birdiePar' => 3]))->json();
        $this->assertSame(3, $created['event']['birdiePar']);
        $id = $created['event']['id'];

        $updated = $this->json('PUT', "/api/events/{$id}", $this->eventBody(['birdiePar' => 5]))->json();
        $this->assertSame(5, $updated['event']['birdiePar']);
        $none = $this->json('PUT', "/api/events/{$id}", $this->eventBody(['birdiePar' => null]))->json();
        $this->assertNull($none['event']['birdiePar']);

        $invalid = $this->json('PUT', "/api/events/{$id}", $this->eventBody(['birdiePar' => 6]));
        $this->assertSame(422, $invalid->statusCode);
        $this->assertSame('validation.in', $invalid->json()['fields']['birdiePar']['key']);
    }

    public function testMemberJoinsWhenRegisteringAndChangesItUntilTheLock(): void
    {
        $this->member();
        $id = $this->tournament(4);
        $this->apiLoginAs('jane', 'Pass123!');

        $registered = $this->json('POST', "/api/events/{$id}/registrations", ['comment' => '', 'birdiePool' => true])->json();
        $this->assertSame(4, $registered['event']['birdiePar']);
        $this->assertTrue($registered['myRegistration']['birdiePool']);

        $left = $this->json('PUT', "/api/events/{$id}/registrations/me/birdie-pool", ['birdiePool' => false]);
        $this->assertSame(200, $left->statusCode);
        $this->assertFalse($left->json()['myRegistration']['birdiePool']);

        DB::$events->lock($id);
        $locked = $this->json('PUT', "/api/events/{$id}/registrations/me/birdie-pool", ['birdiePool' => true]);
        $this->assertSame(409, $locked->statusCode);
        $this->assertSame('events.locked_message', $locked->json()['error']);
    }

    public function testNoPoolNoJoining(): void
    {
        $this->member();
        $id = $this->tournament(null);
        $this->apiLoginAs('jane', 'Pass123!');

        $registered = $this->json('POST', "/api/events/{$id}/registrations", ['comment' => '', 'birdiePool' => true])->json();
        $this->assertNull($registered['event']['birdiePar']);
        $this->assertFalse($registered['myRegistration']['birdiePool']);

        $toggle = $this->json('PUT', "/api/events/{$id}/registrations/me/birdie-pool", ['birdiePool' => true]);
        $this->assertSame(409, $toggle->statusCode);
        $this->assertSame('events.no_birdie_pool', $toggle->json()['error']);
    }

    public function testToggleNeedsARegistration(): void
    {
        $this->member();
        $id = $this->tournament();
        $this->apiLoginAs('jane', 'Pass123!');

        $this->assertSame(404, $this->json('PUT', "/api/events/{$id}/registrations/me/birdie-pool", ['birdiePool' => true])->statusCode);
        $this->assertSame(404, $this->json('PUT', '/api/events/999999/registrations/me/birdie-pool', ['birdiePool' => true])->statusCode);
    }

    public function testAdminRegistersAndTogglesMembersAndGuestsAlsoWhenLocked(): void
    {
        $janeId = $this->member();
        $id = $this->tournament();
        $guestId = DB::$guests->add($id, true, 'Gus', 'Guest', null, null, null);
        DB::$events->lock($id);
        $this->apiLoginAs('admin', 'Admin123!');

        $registered = $this->json('POST', "/api/events/{$id}/registrations/{$janeId}", ['comment' => '', 'birdiePool' => true])->json();
        $this->assertTrue($registered['registrations'][0]['birdiePool']);

        $removed = $this->json('PUT', "/api/events/{$id}/registrations/{$janeId}/birdie-pool", ['birdiePool' => false])->json();
        $this->assertFalse($removed['registrations'][0]['birdiePool']);

        $guest = $this->json('PUT', "/api/events/{$id}/guests/{$guestId}/birdie-pool", ['birdiePool' => true])->json();
        $this->assertTrue($guest['guests'][0]['birdiePool']);

        $this->assertSame(404, $this->json('PUT', "/api/events/{$id}/registrations/999999/birdie-pool", ['birdiePool' => true])->statusCode);
    }

    public function testGuestsJoinOnTheGuestForm(): void
    {
        $id = $this->tournament(3);
        $noPool = $this->tournament(null);
        $this->json('GET', '/api/auth/me');
        $body = ['male' => true, 'firstName' => 'Gus', 'lastName' => 'Guest', 'email' => 'gus@example.com', 'handicap' => '18.4', 'comment' => '', 'birdiePool' => true];

        $this->assertSame(3, $this->json('GET', "/api/events/{$id}/guest-info")->json()['birdiePar']);
        $this->assertSame(204, $this->json('POST', "/api/events/{$id}/guests", $body)->statusCode);
        $this->assertSame(204, $this->json('POST', "/api/events/{$noPool}/guests", $body)->statusCode);

        $this->assertTrue(DB::$guests->allForEvent($id)[0]->birdiePool);
        $this->assertFalse(DB::$guests->allForEvent($noPool)[0]->birdiePool);
    }

    public function testCsvExportHasABirdieColumnOnlyForPoolTournaments(): void
    {
        $janeId = $this->member();
        $id = $this->tournament();
        DB::$events->register($id, $janeId, '', birdiePool: true);
        DB::$guests->add($id, true, 'Gus', 'Guest', null, null, null, false);
        $noPool = $this->tournament(null);
        $this->apiLoginAs('admin', 'Admin123!');

        $lines = explode("\r\n", preg_replace('/^\xEF\xBB\xBF/', '', $this->json('GET', "/api/events/{$id}/export")->body));
        $this->assertStringEndsWith('"Birdie-Pool"', $lines[0]);
        $this->assertStringEndsWith('"Ja"', $lines[1]);
        $this->assertStringEndsWith('"Nein"', $lines[2]);

        $this->assertStringNotContainsString('Birdie', $this->json('GET', "/api/events/{$noPool}/export")->body);
    }

    public function testBulkCreateContinuesTheRhythmFromTheLastPoolTournament(): void
    {
        $this->tournament(4, '2099-05-28');
        $this->tournament(null, '2099-05-30');
        $this->apiLoginAs('admin', 'Admin123!');
        $body = ['startDate' => '2099-06-01', 'endDate' => '2099-06-30', 'dayOfWeek' => 4, 'name' => 'Herrentag', 'capacity' => 10,
            'mixed' => true, 'description' => null, 'priceMembers' => null, 'priceGuests' => null,
            'registrationCloseDays' => null, 'registrationCloseTime' => null, 'birdiePool' => true];

        $events = $this->json('POST', '/api/events/bulk/preview', $body)->json()['events'];

        // Thursdays 4, 11, 18, 25 June: the last pool tournament had par 4, so 5 → 3 → 4 → 5
        $this->assertSame([5, 3, 4, 5], array_column($events, 'birdiePar'));
        $this->assertSame(4, $this->json('POST', '/api/events/bulk', ['events' => $events])->json()['created']);
        $pars = array_map(fn($e) => $e->birdiePar, array_values(array_filter(DB::$events->all(), fn($e) => $e->date >= '2099-06-01')));
        $this->assertSame([5, 3, 4, 5], $pars);

        $without = $this->json('POST', '/api/events/bulk/preview', ['birdiePool' => false] + $body)->json()['events'];
        $this->assertSame([null, null, null, null], array_column($without, 'birdiePar'));
    }

    public function testFirstPoolTournamentStartsWithPar3(): void
    {
        $this->apiLoginAs('admin', 'Admin123!');
        $events = $this->json('POST', '/api/events/bulk/preview', ['startDate' => '2099-06-01', 'endDate' => '2099-06-12',
            'dayOfWeek' => 4, 'name' => 'Herrentag', 'capacity' => 10, 'mixed' => true, 'birdiePool' => true])->json()['events'];

        $this->assertSame([3, 4], array_column($events, 'birdiePar'));
    }

    public function testFlavourWithoutBirdiePool(): void
    {
        Flavor::override(['birdiePool' => false]);
        $janeId = $this->member();
        $id = $this->tournament(4);
        $this->apiLoginAs('admin', 'Admin123!');

        // not shown, not saved, no routes, nothing joined
        $this->assertNull($this->json('GET', "/api/events/{$id}/admin")->json()['event']['birdiePar']);
        $this->json('PUT', "/api/events/{$id}", $this->eventBody(['birdiePar' => 3]));
        $this->assertSame(4, DB::$events->get($id, 0)->birdiePar);
        $this->json('POST', "/api/events/{$id}/registrations/{$janeId}", ['comment' => '', 'birdiePool' => true]);
        $this->assertFalse(DB::$events->registrations($id)[0]->birdiePool);
        $this->assertSame(404, $this->json('PUT', "/api/events/{$id}/registrations/{$janeId}/birdie-pool", ['birdiePool' => true])->statusCode);
        $this->assertStringNotContainsString('Birdie', $this->json('GET', "/api/events/{$id}/export")->body);
    }
}
