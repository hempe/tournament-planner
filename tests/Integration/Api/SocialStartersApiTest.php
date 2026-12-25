<?php

declare(strict_types=1);

namespace TP\Tests\Integration\Api;

use TP\Models\DB;
use TP\Tests\Integration\IntegrationTestCase;

/**
 * Starters (Vorspeisen) at dinners: the admin lists them like the main courses; when a dinner offers starters, every
 * registration (member, member's guest, guest, admin) must pick one. Dinners without starters work as before.
 */
class SocialStartersApiTest extends IntegrationTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanDatabase();
    }

    private function dinner(string $starters = 'Suppe,Salat'): int
    {
        return DB::$socialEvents->add('Dinner', '2099-06-10', null, null, null, 'Fisch,Fleisch', '4,6', $starters);
    }

    private function member(string $name = 'jane'): int
    {
        return DB::$users->create($name, 'Pass123!', firstName: ucfirst($name), lastName: 'Doe');
    }

    private function starterId(int $id, int $index = 0): int
    {
        return DB::$socialEvents->starters($id)[$index]->id;
    }

    private function menuId(int $id, int $index = 0): int
    {
        return DB::$socialEvents->menus($id)[$index]->id;
    }

    public function testStartersAreListedApartFromTheMainCourses(): void
    {
        $this->member();
        $id = $this->dinner();
        $this->apiLoginAs('jane', 'Pass123!');

        $data = $this->json('GET', "/api/social-events/{$id}")->json();

        $this->assertSame(['Suppe', 'Salat'], array_column($data['starters'], 'name'));
        $this->assertSame(['Fisch', 'Fleisch'], array_column($data['menus'], 'name'));
    }

    public function testAMemberMustPickAStarterAndMayChangeIt(): void
    {
        $this->member();
        $id = $this->dinner();
        $this->apiLoginAs('jane', 'Pass123!');
        $uri = "/api/social-events/{$id}/registrations";

        $missing = $this->json('POST', $uri, ['menuId' => $this->menuId($id), 'tableId' => null]);
        $this->assertSame(422, $missing->statusCode);
        $this->assertSame('social_events.invalid_starter', $missing->json()['fields']['starterId']['key']);
        // a main course is no starter
        $wrong = $this->json('POST', $uri, ['starterId' => $this->menuId($id), 'menuId' => $this->menuId($id), 'tableId' => null]);
        $this->assertSame('social_events.invalid_starter', $wrong->json()['fields']['starterId']['key']);

        $ok = $this->json('POST', $uri, ['starterId' => $this->starterId($id, 1), 'menuId' => $this->menuId($id), 'tableId' => null]);
        $this->assertSame(200, $ok->statusCode);
        $this->assertSame('Salat', $ok->json()['myRegistration']['starterName']);
        $this->assertSame('Fisch', $ok->json()['myRegistration']['menuName']);

        $changed = $this->json('PATCH', "{$uri}/me", ['starterId' => $this->starterId($id), 'menuId' => $this->menuId($id, 1), 'tableId' => null]);
        $this->assertSame(200, $changed->statusCode);
        $this->assertSame('Suppe', $changed->json()['myRegistration']['starterName']);
        $this->assertSame('Fleisch', $changed->json()['myRegistration']['menuName']);
    }

    public function testDinnerWithoutStartersNeedsNoneAndIgnoresOne(): void
    {
        $this->member();
        $id = $this->dinner('');
        $other = $this->dinner();
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('POST', "/api/social-events/{$id}/registrations", [
            'starterId' => $this->starterId($other),
            'menuId' => $this->menuId($id),
            'tableId' => null,
        ]);

        $this->assertSame(200, $response->statusCode);
        $this->assertSame([], $response->json()['starters']);
        $this->assertNull($response->json()['myRegistration']['starterId']);
    }

    public function testMembersGuestsPickAStarterToo(): void
    {
        $janeId = $this->member();
        $id = $this->dinner();
        DB::$socialEvents->register($id, $janeId, $this->menuId($id), null, $this->starterId($id));
        $this->apiLoginAs('jane', 'Pass123!');
        $uri = "/api/social-events/{$id}/registrations/me/guests";

        $missing = $this->json('POST', $uri, ['firstName' => 'Gus', 'lastName' => 'Guest', 'menuId' => $this->menuId($id), 'tableId' => null]);
        $this->assertSame(422, $missing->statusCode);

        $added = $this->json('POST', $uri, ['firstName' => 'Gus', 'lastName' => 'Guest', 'starterId' => $this->starterId($id, 1), 'menuId' => $this->menuId($id), 'tableId' => null]);
        $this->assertSame(200, $added->statusCode);
        $guest = $added->json()['myGuests'][0];
        $this->assertSame('Salat', $guest['starterName']);

        $changed = $this->json('PATCH', "{$uri}/{$guest['id']}", ['starterId' => $this->starterId($id), 'menuId' => $this->menuId($id), 'tableId' => null]);
        $this->assertSame('Suppe', $changed->json()['myGuests'][0]['starterName']);
    }

    public function testGuestRegistrationRequiresAStarter(): void
    {
        $id = $this->dinner();
        $this->json('GET', '/api/auth/me');
        $body = ['firstName' => 'Gus', 'lastName' => 'Guest', 'email' => 'gus@example.com', 'menuId' => $this->menuId($id), 'tableId' => null];

        $info = $this->json('GET', "/api/social-events/{$id}/guest-info")->json();
        $this->assertSame(['Suppe', 'Salat'], array_column($info['starters'], 'name'));

        $missing = $this->json('POST', "/api/social-events/{$id}/guests", $body);
        $this->assertSame(422, $missing->statusCode);
        $this->assertArrayHasKey('starterId', $missing->json()['fields']);

        $ok = $this->json('POST', "/api/social-events/{$id}/guests", $body + ['starterId' => $this->starterId($id)]);
        $this->assertSame(204, $ok->statusCode);
        $this->assertSame('Suppe', DB::$socialEvents->registrations($id)[0]->starterName);
    }

    public function testAdminCreatesChangesAndRegistersWithStarters(): void
    {
        $this->apiLoginAs('admin', 'Admin123!');
        $body = ['name' => 'Dinner', 'date' => '2099-06-01', 'tournamentId' => null, 'description' => null, 'registrationClose' => null,
            'menus' => 'Fisch,Fleisch', 'tables' => '4,6', 'starters' => 'Suppe, Salat'];

        $created = $this->json('POST', '/api/social-events', $body)->json();
        $id = $created['event']['id'];
        $this->assertSame('Suppe, Salat', $created['starters']);
        $this->assertSame(['Suppe', 'Salat'], array_column($created['starterOptions'], 'name'));
        $this->assertSame(['Fisch', 'Fleisch'], array_column($created['menuOptions'], 'name'));

        $janeId = $this->member();
        $missing = $this->json('POST', "/api/social-events/{$id}/registrations/{$janeId}", ['menuId' => $this->menuId($id), 'tableId' => null]);
        $this->assertSame(422, $missing->statusCode);
        $registered = $this->json('POST', "/api/social-events/{$id}/registrations/{$janeId}", ['starterId' => $this->starterId($id), 'menuId' => $this->menuId($id), 'tableId' => null]);
        $this->assertSame('Suppe', $registered->json()['registrations'][0]['starterName']);
        $registrationId = $registered->json()['registrations'][0]['id'];

        $changed = $this->json('PATCH', "/api/social-events/{$id}/registrations/{$registrationId}", ['starterId' => $this->starterId($id, 1), 'menuId' => $this->menuId($id), 'tableId' => null]);
        $this->assertSame('Salat', $changed->json()['registrations'][0]['starterName']);

        // removing the chosen starter is refused (like a main course in use); an unused one may go
        $inUse = $this->json('PUT', "/api/social-events/{$id}", ['starters' => 'Suppe'] + $body);
        $this->assertSame(409, $inUse->statusCode);
        $this->assertSame('social_events.starter_in_use', $inUse->json()['error']);
        $this->assertSame('Salat', $inUse->json()['params']['menu']);
        $updated = $this->json('PUT', "/api/social-events/{$id}", ['starters' => 'Salat, Carpaccio'] + $body);
        $this->assertSame(200, $updated->statusCode);
        $this->assertSame('Salat, Carpaccio', $updated->json()['starters']);
        // the main courses stay untouched by the starter list
        $this->assertSame(['Fisch', 'Fleisch'], array_column($updated->json()['menuOptions'], 'name'));
    }

    public function testDeletingADinnerWithStarterChoicesWorks(): void
    {
        $janeId = $this->member();
        $id = $this->dinner();
        DB::$socialEvents->register($id, $janeId, $this->menuId($id), null, $this->starterId($id));
        $this->apiLoginAs('admin', 'Admin123!');

        $this->assertSame(204, $this->json('DELETE', "/api/social-events/{$id}")->statusCode);
        $this->assertNull(DB::$socialEvents->get($id, 0));
    }
}
