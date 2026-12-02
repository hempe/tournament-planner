<?php

declare(strict_types=1);

namespace TP\Tests\Integration\Api;

use TP\Models\DB;
use TP\Tests\Integration\IntegrationTestCase;

class SocialEventsApiTest extends IntegrationTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanDatabase();
    }

    private function member(string $name = 'jane', string $first = 'Jane', string $last = 'Doe'): int
    {
        return DB::$users->create($name, 'Pass123!', firstName: $first, lastName: $last);
    }

    private function dinner(string $menus = 'Fisch,Fleisch', string $tables = '4,6'): int
    {
        return DB::$socialEvents->add('Dinner', '2099-06-10', null, 'Nice', null, $menus, $tables);
    }

    private function menuId(int $id, int $index = 0): int
    {
        return DB::$socialEvents->menus($id)[$index]->id;
    }

    private function tableId(int $id, int $index = 0): int
    {
        return DB::$socialEvents->tables($id)[$index]->id;
    }

    public function testAnonymousGets401(): void
    {
        $id = $this->dinner();

        $get = $this->json('GET', "/api/social-events/{$id}");
        $this->assertSame(401, $get->statusCode);
        $this->assertSame(['error' => 'auth.login_required'], $get->json());

        $post = $this->json('POST', "/api/social-events/{$id}/registrations", ['menuId' => null, 'tableId' => null]);
        $this->assertSame(401, $post->statusCode);
    }

    public function testDetailListsMenusTablesAndParticipants(): void
    {
        $this->member('jane');
        $bobId = $this->member('bob', 'Bob', 'Builder');
        $id = $this->dinner();
        DB::$socialEvents->register($id, $bobId, $this->menuId($id), $this->tableId($id));
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('GET', "/api/social-events/{$id}");

        $this->assertSame(200, $response->statusCode);
        $data = $response->json();
        $this->assertSame('Dinner', $data['event']['name']);
        $this->assertSame('Nice', $data['description']);
        $this->assertSame(['Fisch', 'Fleisch'], array_column($data['menus'], 'name'));
        $this->assertSame([4, 6], array_column($data['tables'], 'capacity'));
        $this->assertNull($data['myRegistration']);
        $this->assertCount(1, $data['participants']);
        $this->assertSame(1, $data['participants'][0]['tableNumber']);
    }

    public function testRegisterWithMenuAndTable(): void
    {
        $this->member();
        $id = $this->dinner();
        $tableId = $this->tableId($id);
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('POST', "/api/social-events/{$id}/registrations", [
            'menuId' => $this->menuId($id, 1),
            'tableId' => $tableId,
        ]);

        $this->assertSame(200, $response->statusCode);
        $data = $response->json();
        $this->assertSame('Fleisch', $data['myRegistration']['menuName']);
        $this->assertSame(1, $data['myRegistration']['tableNumber']);
        $this->assertSame(3, $data['tables'][0]['available']);
        $this->assertTrue($data['event']['userRegistered']);
    }

    public function testRegisterWithoutMenuWhenMenusExistIs422(): void
    {
        $this->member();
        $id = $this->dinner();
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('POST', "/api/social-events/{$id}/registrations", ['menuId' => null, 'tableId' => null]);

        $this->assertSame(422, $response->statusCode);
        $body = $response->json();
        $this->assertSame('validation.failed', $body['error']);
        $this->assertSame('social_events.invalid_menu', $body['fields']['menuId']['key']);
    }

    public function testRegisterWithForeignMenuIs422(): void
    {
        $this->member();
        $id = $this->dinner();
        $other = $this->dinner();
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('POST', "/api/social-events/{$id}/registrations", ['menuId' => $this->menuId($other), 'tableId' => null]);

        $this->assertSame(422, $response->statusCode);
        $this->assertSame('social_events.invalid_menu', $response->json()['fields']['menuId']['key']);
        $this->assertSame([], DB::$socialEvents->registrations($id));
    }

    public function testRegisterWithForeignTableIs422(): void
    {
        $this->member();
        $id = $this->dinner();
        $other = $this->dinner();
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('POST', "/api/social-events/{$id}/registrations", [
            'menuId' => $this->menuId($id),
            'tableId' => $this->tableId($other),
        ]);

        $this->assertSame(422, $response->statusCode);
        $this->assertSame('social_events.invalid_table', $response->json()['fields']['tableId']['key']);
    }

    public function testRegisterOnLockedEventIs409(): void
    {
        $this->member();
        $id = $this->dinner();
        DB::$socialEvents->lock($id);
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('POST', "/api/social-events/{$id}/registrations", ['menuId' => $this->menuId($id), 'tableId' => null]);

        $this->assertSame(409, $response->statusCode);
        $this->assertSame(['error' => 'social_events.locked_message'], $response->json());
        $this->assertSame([], DB::$socialEvents->registrations($id));
    }

    public function testRegisterOnFullEventIs409(): void
    {
        $this->member();
        $bobId = $this->member('bob', 'Bob', 'Builder');
        $id = $this->dinner('', '1');
        DB::$socialEvents->register($id, $bobId, null, null);
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('POST', "/api/social-events/{$id}/registrations", ['menuId' => null, 'tableId' => null]);

        $this->assertSame(409, $response->statusCode);
        $this->assertSame(['error' => 'social_events.event_full'], $response->json());
    }

    public function testRegisterOnFullTableIs409(): void
    {
        $this->member();
        $bobId = $this->member('bob', 'Bob', 'Builder');
        $id = $this->dinner('', '1,5');
        $tableId = $this->tableId($id);
        DB::$socialEvents->register($id, $bobId, null, $tableId);
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('POST', "/api/social-events/{$id}/registrations", ['menuId' => null, 'tableId' => $tableId]);

        $this->assertSame(409, $response->statusCode);
        $this->assertSame(['error' => 'social_events.table_full'], $response->json());
    }

    public function testRegisterWithoutMenusIgnoresMenuId(): void
    {
        $this->member();
        $id = $this->dinner('', '4');
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('POST', "/api/social-events/{$id}/registrations", ['menuId' => null, 'tableId' => null]);

        $this->assertSame(200, $response->statusCode);
        $this->assertNull($response->json()['myRegistration']['menuName']);
    }

    public function testRegisteringTwiceIsIdempotent(): void
    {
        $this->member();
        $id = $this->dinner();
        $this->apiLoginAs('jane', 'Pass123!');
        $body = ['menuId' => $this->menuId($id), 'tableId' => null];
        $this->json('POST', "/api/social-events/{$id}/registrations", $body);

        $response = $this->json('POST', "/api/social-events/{$id}/registrations", $body);

        $this->assertSame(200, $response->statusCode);
        $this->assertCount(1, DB::$socialEvents->registrations($id));
        $this->assertNotNull($response->json()['myRegistration']);
    }

    public function testUnregisterClearsOwnRegistration(): void
    {
        $userId = $this->member();
        $id = $this->dinner();
        DB::$socialEvents->register($id, $userId, $this->menuId($id), null);
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('DELETE', "/api/social-events/{$id}/registrations/me");

        $this->assertSame(200, $response->statusCode);
        $this->assertNull($response->json()['myRegistration']);
        $this->assertSame([], DB::$socialEvents->registrations($id));
    }

    public function testUnregisterOnLockedEventIs409(): void
    {
        $userId = $this->member();
        $id = $this->dinner();
        DB::$socialEvents->register($id, $userId, $this->menuId($id), null);
        DB::$socialEvents->lock($id);
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('DELETE', "/api/social-events/{$id}/registrations/me");

        $this->assertSame(409, $response->statusCode);
        $this->assertSame(['error' => 'social_events.locked_message'], $response->json());
        $this->assertCount(1, DB::$socialEvents->registrations($id));
    }

    public function testUnknownEventIs404(): void
    {
        $this->member();
        $this->apiLoginAs('jane', 'Pass123!');

        foreach (['GET' => '', 'DELETE' => '/registrations/me'] as $method => $suffix) {
            $response = $this->json($method, '/api/social-events/999999' . $suffix);
            $this->assertSame(404, $response->statusCode, $method);
            $this->assertSame(['error' => 'social_events.not_found'], $response->json());
        }
        $post = $this->json('POST', '/api/social-events/999999/registrations', ['menuId' => null, 'tableId' => null]);
        $this->assertSame(404, $post->statusCode);
        $this->assertSame(['error' => 'social_events.not_found'], $post->json());
    }

    public function testChangeRegistrationUpdatesMenuAndTableInPlace(): void
    {
        $userId = $this->member();
        $id = $this->dinner();
        DB::$socialEvents->register($id, $userId, $this->menuId($id, 0), $this->tableId($id, 0));
        $before = DB::$socialEvents->getUserRegistration($id, $userId);
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('PATCH', "/api/social-events/{$id}/registrations/me", [
            'menuId' => $this->menuId($id, 1),
            'tableId' => $this->tableId($id, 1),
        ]);

        $this->assertSame(200, $response->statusCode);
        $mine = $response->json()['myRegistration'];
        $this->assertSame('Fleisch', $mine['menuName']);
        $this->assertSame($this->menuId($id, 1), $mine['menuId']);
        $this->assertSame(2, $mine['tableNumber']);
        $this->assertSame($this->tableId($id, 1), $mine['tableId']);
        $registrations = DB::$socialEvents->registrations($id);
        $this->assertCount(1, $registrations);
        $this->assertSame($before->id, $registrations[0]->id);
    }

    public function testChangeRegistrationToNoPreference(): void
    {
        $userId = $this->member();
        $id = $this->dinner();
        DB::$socialEvents->register($id, $userId, $this->menuId($id), $this->tableId($id));
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('PATCH', "/api/social-events/{$id}/registrations/me", ['menuId' => $this->menuId($id), 'tableId' => null]);

        $this->assertSame(200, $response->statusCode);
        $this->assertNull($response->json()['myRegistration']['tableNumber']);
    }

    public function testChangeRegistrationOnLockedEventIs409(): void
    {
        $userId = $this->member();
        $id = $this->dinner();
        DB::$socialEvents->register($id, $userId, $this->menuId($id), null);
        DB::$socialEvents->lock($id);
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('PATCH', "/api/social-events/{$id}/registrations/me", ['menuId' => $this->menuId($id, 1), 'tableId' => null]);

        $this->assertSame(409, $response->statusCode);
        $this->assertSame(['error' => 'social_events.locked_message'], $response->json());
        $this->assertSame('Fisch', DB::$socialEvents->getUserRegistration($id, $userId)->menuName);
    }

    public function testChangeRegistrationWhenNotRegisteredIs404(): void
    {
        $this->member();
        $id = $this->dinner();
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('PATCH', "/api/social-events/{$id}/registrations/me", ['menuId' => $this->menuId($id), 'tableId' => null]);

        $this->assertSame(404, $response->statusCode);
        $this->assertSame(['error' => 'social_events.not_registered'], $response->json());
        $this->assertSame([], DB::$socialEvents->registrations($id));
    }

    public function testChangeRegistrationOnUnknownEventIs404(): void
    {
        $this->member();
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('PATCH', '/api/social-events/999999/registrations/me', ['menuId' => null, 'tableId' => null]);

        $this->assertSame(404, $response->statusCode);
        $this->assertSame(['error' => 'social_events.not_found'], $response->json());
    }

    public function testChangeRegistrationRequiresMenu(): void
    {
        $userId = $this->member();
        $id = $this->dinner();
        DB::$socialEvents->register($id, $userId, $this->menuId($id), null);
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('PATCH', "/api/social-events/{$id}/registrations/me", ['menuId' => null, 'tableId' => null]);

        $this->assertSame(422, $response->statusCode);
        $this->assertSame('social_events.invalid_menu', $response->json()['fields']['menuId']['key']);
    }

    public function testChangeRegistrationWithForeignTableIs422(): void
    {
        $userId = $this->member();
        $id = $this->dinner();
        $other = $this->dinner();
        DB::$socialEvents->register($id, $userId, $this->menuId($id), null);
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('PATCH', "/api/social-events/{$id}/registrations/me", [
            'menuId' => $this->menuId($id),
            'tableId' => $this->tableId($other),
        ]);

        $this->assertSame(422, $response->statusCode);
        $this->assertSame('social_events.invalid_table', $response->json()['fields']['tableId']['key']);
    }

    public function testChangeRegistrationToFullTableIs409(): void
    {
        $janeId = $this->member();
        $bobId = $this->member('bob', 'Bob', 'Builder');
        $id = $this->dinner('', '1,5');
        DB::$socialEvents->register($id, $bobId, null, $this->tableId($id, 0));
        DB::$socialEvents->register($id, $janeId, null, $this->tableId($id, 1));
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('PATCH', "/api/social-events/{$id}/registrations/me", ['menuId' => null, 'tableId' => $this->tableId($id, 0)]);

        $this->assertSame(409, $response->statusCode);
        $this->assertSame(['error' => 'social_events.table_full'], $response->json());
        $this->assertSame(2, DB::$socialEvents->getUserRegistration($id, $janeId)->tableNumber);
    }

    public function testChangeRegistrationKeepsOwnFullTable(): void
    {
        $userId = $this->member();
        $id = $this->dinner('Fisch,Fleisch', '1');
        DB::$socialEvents->register($id, $userId, $this->menuId($id, 0), $this->tableId($id));
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('PATCH', "/api/social-events/{$id}/registrations/me", [
            'menuId' => $this->menuId($id, 1),
            'tableId' => $this->tableId($id),
        ]);

        $this->assertSame(200, $response->statusCode);
        $this->assertSame('Fleisch', $response->json()['myRegistration']['menuName']);
    }

    public function testChangeRegistrationWhenEventIsFullIsAllowed(): void
    {
        $janeId = $this->member();
        $bobId = $this->member('bob', 'Bob', 'Builder');
        $id = $this->dinner('', '1,1');
        DB::$socialEvents->register($id, $janeId, null, $this->tableId($id, 0));
        DB::$socialEvents->register($id, $bobId, null, null);
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('PATCH', "/api/social-events/{$id}/registrations/me", ['menuId' => null, 'tableId' => null]);

        $this->assertSame(200, $response->statusCode);
        $this->assertNull($response->json()['myRegistration']['tableNumber']);
    }

    public function testChangeRegistrationAnonymousIs401(): void
    {
        $id = $this->dinner();
        $this->json('GET', "/api/social-events/{$id}"); // issues the CSRF token

        $response = $this->json('PATCH', "/api/social-events/{$id}/registrations/me", ['menuId' => null, 'tableId' => null]);

        $this->assertSame(401, $response->statusCode);
    }

    private function registeredJane(string $menus = 'Fisch,Fleisch', string $tables = '4,6'): array
    {
        $userId = $this->member();
        $id = $this->dinner($menus, $tables);
        DB::$socialEvents->register($id, $userId, $menus === '' ? null : $this->menuId($id), null);
        $this->apiLoginAs('jane', 'Pass123!');
        return [$id, $userId];
    }

    public function testMemberAddsGuestLinkedToThem(): void
    {
        [$id, $userId] = $this->registeredJane();

        $response = $this->json('POST', "/api/social-events/{$id}/registrations/me/guests", [
            'firstName' => ' Maria ',
            'lastName' => 'Doe',
            'menuId' => $this->menuId($id, 1),
            'tableId' => $this->tableId($id),
        ]);

        $this->assertSame(200, $response->statusCode);
        $guests = $response->json()['myGuests'];
        $this->assertCount(1, $guests);
        $this->assertSame('Maria Doe', $guests[0]['name']);
        $this->assertSame('Fleisch', $guests[0]['menuName']);
        $this->assertSame(1, $guests[0]['tableNumber']);
        $this->assertContains('Maria Doe', array_column($response->json()['participants'], 'name'));
        $this->assertSame($userId, DB::$socialEvents->guestsOf($id, $userId)[0]->guestOfUserId);
    }

    public function testMyGuestsOnlyListsOwnGuests(): void
    {
        [$id] = $this->registeredJane();
        $bobId = $this->member('bob', 'Bob', 'Builder');
        DB::$socialEvents->registerGuest($id, 'Bea', 'Builder', '', $this->menuId($id), null, $bobId);
        DB::$socialEvents->registerGuest($id, 'Solo', 'Guest', 'solo@example.com', $this->menuId($id), null);

        $response = $this->json('GET', "/api/social-events/{$id}");

        $this->assertSame([], $response->json()['myGuests']);
        $this->assertCount(3, $response->json()['participants']);
    }

    public function testAddGuestRules(): void
    {
        [$id] = $this->registeredJane('Fisch,Fleisch', '4');
        $url = "/api/social-events/{$id}/registrations/me/guests";

        $noName = $this->json('POST', $url, ['firstName' => '', 'lastName' => '', 'menuId' => $this->menuId($id), 'tableId' => null]);
        $this->assertSame(422, $noName->statusCode);
        $this->assertArrayHasKey('firstName', $noName->json()['fields']);
        $this->assertArrayHasKey('lastName', $noName->json()['fields']);

        $noMenu = $this->json('POST', $url, ['firstName' => 'Maria', 'lastName' => 'Doe', 'menuId' => null, 'tableId' => null]);
        $this->assertSame(422, $noMenu->statusCode);
        $this->assertSame('social_events.invalid_menu', $noMenu->json()['fields']['menuId']['key']);

        for ($i = 0; $i < 3; $i++) {
            $ok = $this->json('POST', $url, ['firstName' => "G{$i}", 'lastName' => 'Doe', 'menuId' => $this->menuId($id), 'tableId' => null]);
            $this->assertSame(200, $ok->statusCode);
        }
        $full = $this->json('POST', $url, ['firstName' => 'Too', 'lastName' => 'Many', 'menuId' => $this->menuId($id), 'tableId' => null]);
        $this->assertSame(409, $full->statusCode);
        $this->assertSame(['error' => 'social_events.event_full'], $full->json());
        $this->assertCount(4, DB::$socialEvents->registrations($id));
    }

    public function testAddGuestRequiresOwnRegistrationAndUnlockedEvent(): void
    {
        $janeId = $this->member();
        $id = $this->dinner();
        $this->apiLoginAs('jane', 'Pass123!');
        $body = ['firstName' => 'Maria', 'lastName' => 'Doe', 'menuId' => $this->menuId($id), 'tableId' => null];

        $notRegistered = $this->json('POST', "/api/social-events/{$id}/registrations/me/guests", $body);
        $this->assertSame(404, $notRegistered->statusCode);
        $this->assertSame(['error' => 'social_events.not_registered'], $notRegistered->json());

        DB::$socialEvents->register($id, $janeId, $this->menuId($id), null);
        DB::$socialEvents->lock($id);
        $locked = $this->json('POST', "/api/social-events/{$id}/registrations/me/guests", $body);
        $this->assertSame(409, $locked->statusCode);
        $this->assertSame(['error' => 'social_events.locked_message'], $locked->json());

        $unknown = $this->json('POST', '/api/social-events/999999/registrations/me/guests', $body);
        $this->assertSame(404, $unknown->statusCode);
        $this->assertSame(['error' => 'social_events.not_found'], $unknown->json());

        $this->assertCount(1, DB::$socialEvents->registrations($id));
    }

    public function testMemberRemovesOwnGuestOnly(): void
    {
        [$id, $userId] = $this->registeredJane();
        $bobId = $this->member('bob', 'Bob', 'Builder');
        DB::$socialEvents->registerGuest($id, 'Maria', 'Doe', '', $this->menuId($id), null, $userId);
        DB::$socialEvents->registerGuest($id, 'Bea', 'Builder', '', $this->menuId($id), null, $bobId);
        $maria = DB::$socialEvents->guestsOf($id, $userId)[0]->id;
        $bea = DB::$socialEvents->guestsOf($id, $bobId)[0]->id;

        $foreign = $this->json('DELETE', "/api/social-events/{$id}/registrations/me/guests/{$bea}");
        $this->assertSame(404, $foreign->statusCode);

        $response = $this->json('DELETE', "/api/social-events/{$id}/registrations/me/guests/{$maria}");
        $this->assertSame(200, $response->statusCode);
        $this->assertSame([], $response->json()['myGuests']);
        $names = array_map(fn($r) => $r->displayName, DB::$socialEvents->registrations($id));
        sort($names);
        $this->assertSame(['Bea Builder', 'Jane Doe'], $names);
    }

    public function testRemoveGuestOnLockedEventIs409(): void
    {
        [$id, $userId] = $this->registeredJane();
        DB::$socialEvents->registerGuest($id, 'Maria', 'Doe', '', $this->menuId($id), null, $userId);
        $maria = DB::$socialEvents->guestsOf($id, $userId)[0]->id;
        DB::$socialEvents->lock($id);

        $response = $this->json('DELETE', "/api/social-events/{$id}/registrations/me/guests/{$maria}");

        $this->assertSame(409, $response->statusCode);
        $this->assertCount(2, DB::$socialEvents->registrations($id));
    }

    public function testUnregisterAlsoRemovesOwnGuests(): void
    {
        [$id, $userId] = $this->registeredJane();
        $bobId = $this->member('bob', 'Bob', 'Builder');
        DB::$socialEvents->register($id, $bobId, $this->menuId($id), null);
        DB::$socialEvents->registerGuest($id, 'Maria', 'Doe', '', $this->menuId($id), null, $userId);
        DB::$socialEvents->registerGuest($id, 'Bea', 'Builder', '', $this->menuId($id), null, $bobId);

        $response = $this->json('DELETE', "/api/social-events/{$id}/registrations/me");

        $this->assertSame(200, $response->statusCode);
        $names = array_map(fn($r) => $r->displayName, DB::$socialEvents->registrations($id));
        sort($names);
        $this->assertSame(['Bea Builder', 'Bob Builder'], $names);
    }

    public function testMemberGuestsFollowTheGuestsFeature(): void
    {
        [$id] = $this->registeredJane();
        \TP\Core\Flavor::override(['guests' => false]);

        $response = $this->json('POST', "/api/social-events/{$id}/registrations/me/guests", [
            'firstName' => 'Maria', 'lastName' => 'Doe', 'menuId' => $this->menuId($id), 'tableId' => null,
        ]);

        $this->assertSame(404, $response->statusCode);
        $this->assertCount(1, DB::$socialEvents->registrations($id));
    }

    public function testMemberGuestsAnonymousIs401(): void
    {
        $id = $this->dinner();
        $this->json('GET', "/api/social-events/{$id}"); // issues the CSRF token

        $add = $this->json('POST', "/api/social-events/{$id}/registrations/me/guests", ['firstName' => 'A', 'lastName' => 'B', 'menuId' => null, 'tableId' => null]);
        $remove = $this->json('DELETE', "/api/social-events/{$id}/registrations/me/guests/1");

        $this->assertSame(401, $add->statusCode);
        $this->assertSame(401, $remove->statusCode);
    }

    public function testMemberChangesOwnGuestMenuAndTable(): void
    {
        [$id, $userId] = $this->registeredJane('Fisch,Fleisch', '1,4');
        DB::$socialEvents->registerGuest($id, 'Maria', 'Doe', '', $this->menuId($id, 0), $this->tableId($id, 0), $userId);
        $maria = DB::$socialEvents->guestsOf($id, $userId)[0]->id;

        // Table 1 (capacity 1) is full only because of Maria herself: keeping it is fine
        $keep = $this->json('PATCH', "/api/social-events/{$id}/registrations/me/guests/{$maria}", [
            'menuId' => $this->menuId($id, 1),
            'tableId' => $this->tableId($id, 0),
        ]);
        $this->assertSame(200, $keep->statusCode);
        $this->assertSame('Fleisch', $keep->json()['myGuests'][0]['menuName']);

        $move = $this->json('PATCH', "/api/social-events/{$id}/registrations/me/guests/{$maria}", [
            'menuId' => $this->menuId($id, 1),
            'tableId' => $this->tableId($id, 1),
        ]);
        $this->assertSame(200, $move->statusCode);
        $this->assertSame(2, $move->json()['myGuests'][0]['tableNumber']);
        $this->assertCount(2, DB::$socialEvents->registrations($id));
    }

    public function testChangeGuestRules(): void
    {
        [$id, $userId] = $this->registeredJane('Fisch,Fleisch', '1,4');
        $bobId = $this->member('bob', 'Bob', 'Builder');
        DB::$socialEvents->register($id, $bobId, $this->menuId($id), $this->tableId($id, 0));
        DB::$socialEvents->registerGuest($id, 'Maria', 'Doe', '', $this->menuId($id), null, $userId);
        DB::$socialEvents->registerGuest($id, 'Bea', 'Builder', '', $this->menuId($id), null, $bobId);
        $maria = DB::$socialEvents->guestsOf($id, $userId)[0]->id;
        $bea = DB::$socialEvents->guestsOf($id, $bobId)[0]->id;
        $url = "/api/social-events/{$id}/registrations/me/guests/{$maria}";

        $fullTable = $this->json('PATCH', $url, ['menuId' => $this->menuId($id), 'tableId' => $this->tableId($id, 0)]);
        $this->assertSame(409, $fullTable->statusCode);
        $this->assertSame(['error' => 'social_events.table_full'], $fullTable->json());

        $noMenu = $this->json('PATCH', $url, ['menuId' => null, 'tableId' => null]);
        $this->assertSame(422, $noMenu->statusCode);
        $this->assertSame('social_events.invalid_menu', $noMenu->json()['fields']['menuId']['key']);

        $foreign = $this->json('PATCH', "/api/social-events/{$id}/registrations/me/guests/{$bea}", ['menuId' => $this->menuId($id, 1), 'tableId' => null]);
        $this->assertSame(404, $foreign->statusCode);
        $this->assertSame('Fisch', DB::$socialEvents->guestsOf($id, $bobId)[0]->menuName);

        DB::$socialEvents->lock($id);
        $locked = $this->json('PATCH', $url, ['menuId' => $this->menuId($id, 1), 'tableId' => null]);
        $this->assertSame(409, $locked->statusCode);
        $this->assertSame('Fisch', DB::$socialEvents->guestsOf($id, $userId)[0]->menuName);
    }
}
