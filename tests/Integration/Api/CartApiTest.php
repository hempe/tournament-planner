<?php

declare(strict_types=1);

namespace TP\Tests\Integration\Api;

use TP\Models\DB;
use TP\Tests\Integration\IntegrationTestCase;

/** Limited carts per tournament: members ask for one when registering or later, first come first served. */
class CartApiTest extends IntegrationTestCase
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

    private function cup(?int $carts, int $capacity = 10): int
    {
        $id = DB::$events->add('Cup', '2099-06-01', $capacity);
        DB::$events->setCarts($id, $carts);
        return $id;
    }

    private function eventBody(array $override = []): array
    {
        return $override + [
            'name' => 'Cup', 'date' => '2099-06-01', 'capacity' => 10, 'mixed' => true,
            'description' => null, 'priceMembers' => null, 'priceGuests' => null, 'registrationClose' => null, 'carts' => null,
        ];
    }

    public function testAdminSetsAndClearsTheCartLimit(): void
    {
        $this->apiLoginAs('admin', 'Admin123!');

        $created = $this->json('POST', '/api/events', $this->eventBody(['carts' => 10]));
        $this->assertSame(200, $created->statusCode);
        $event = $created->json()['event'];
        $this->assertSame(10, $event['carts']);
        $this->assertSame(10, $event['cartsAvailable']);

        $id = $event['id'];
        $cleared = $this->json('PUT', "/api/events/{$id}", $this->eventBody(['carts' => null]));
        $this->assertNull($cleared->json()['event']['carts']);
        $this->assertNull($cleared->json()['event']['cartsAvailable']);

        $negative = $this->json('PUT', "/api/events/{$id}", $this->eventBody(['carts' => -1]));
        $this->assertSame(422, $negative->statusCode);
        $this->assertArrayHasKey('carts', $negative->json()['fields']);
    }

    public function testLimitCannotGoBelowCartsTaken(): void
    {
        $id = $this->cup(3);
        foreach (['a', 'b'] as $name) {
            DB::$events->register($id, $this->member($name, $name, $name), '', true);
        }
        $this->apiLoginAs('admin', 'Admin123!');

        $tooLow = $this->json('PUT', "/api/events/{$id}", $this->eventBody(['carts' => 1]));
        $this->assertSame(422, $tooLow->statusCode);
        $this->assertSame('events.carts_below_taken', $tooLow->json()['fields']['carts']['key']);
        $this->assertSame(2, $tooLow->json()['fields']['carts']['params']['count']);

        $exact = $this->json('PUT', "/api/events/{$id}", $this->eventBody(['carts' => 2]));
        $this->assertSame(200, $exact->statusCode);
        $this->assertSame(0, $exact->json()['event']['cartsAvailable']);
    }

    public function testMemberRegistersWithACart(): void
    {
        $this->member();
        $id = $this->cup(2);
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('POST', "/api/events/{$id}/registrations", ['comment' => '', 'cart' => true]);

        $this->assertSame(200, $response->statusCode);
        $this->assertTrue($response->json()['myRegistration']['cart']);
        $this->assertSame(1, $response->json()['event']['cartsAvailable']);
    }

    public function testWhenCartsAreGoneTheMemberIsRegisteredWithoutOne(): void
    {
        DB::$events->register($id = $this->cup(1), $this->member('bob', 'Bob', 'B'), '', true);
        $this->member();
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('POST', "/api/events/{$id}/registrations", ['comment' => '', 'cart' => true]);

        $this->assertSame(200, $response->statusCode);
        $this->assertSame('registered', $response->json()['myRegistration']['state']);
        $this->assertFalse($response->json()['myRegistration']['cart']);
        $this->assertSame(0, $response->json()['event']['cartsAvailable']);
    }

    public function testCartIsIgnoredWhenTheTournamentOffersNone(): void
    {
        $this->member();
        $id = $this->cup(null);
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('POST', "/api/events/{$id}/registrations", ['comment' => '', 'cart' => true]);

        $this->assertFalse($response->json()['myRegistration']['cart']);
        $this->assertNull($response->json()['event']['cartsAvailable']);
    }

    public function testRegisteringWithoutTheFieldMeansNoCart(): void
    {
        $this->member();
        $id = $this->cup(2);
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('POST', "/api/events/{$id}/registrations", ['comment' => 'hi']);

        $this->assertFalse($response->json()['myRegistration']['cart']);
        $this->assertSame(2, $response->json()['event']['cartsAvailable']);
    }

    public function testWaitlistedMembersKeepTheirCart(): void
    {
        $id = $this->cup(2, 1);
        DB::$events->register($id, $first = $this->member('a', 'A', 'A'), '', false);
        DB::$events->register($id, $waiting = $this->member('b', 'B', 'B'), '', true);

        $this->assertSame(1, DB::$events->get($id, 0)->cartsAvailable);
        DB::$events->unregister($id, $first);

        $moved = array_values(array_filter(DB::$events->registrations($id), fn($r) => $r->userId === $waiting))[0];
        $this->assertSame(1, $moved->state);
        $this->assertTrue($moved->cart);
    }

    public function testMemberTakesAndReturnsACartUntilLocked(): void
    {
        $janeId = $this->member();
        $id = $this->cup(1);
        DB::$events->register($id, $janeId, '', false);
        $this->apiLoginAs('jane', 'Pass123!');
        $url = "/api/events/{$id}/registrations/me/cart";

        $take = $this->json('PUT', $url, ['cart' => true]);
        $this->assertSame(200, $take->statusCode);
        $this->assertTrue($take->json()['myRegistration']['cart']);
        $this->assertSame(0, $take->json()['event']['cartsAvailable']);

        $again = $this->json('PUT', $url, ['cart' => true]);
        $this->assertSame(200, $again->statusCode, 'keeping the own cart is fine even when none are left');

        $give = $this->json('PUT', $url, ['cart' => false]);
        $this->assertFalse($give->json()['myRegistration']['cart']);
        $this->assertSame(1, $give->json()['event']['cartsAvailable']);

        DB::$events->lock($id);
        $locked = $this->json('PUT', $url, ['cart' => true]);
        $this->assertSame(409, $locked->statusCode);
        $this->assertSame(['error' => 'events.locked_message'], $locked->json());
    }

    public function testTakingACartFailsWhenNoneAreLeftOrNoneAreOffered(): void
    {
        $janeId = $this->member();
        $id = $this->cup(1);
        DB::$events->register($id, $this->member('bob', 'Bob', 'B'), '', true);
        DB::$events->register($id, $janeId, '', false);
        $noCarts = $this->cup(null);
        DB::$events->register($noCarts, $janeId, '', false);
        $this->apiLoginAs('jane', 'Pass123!');

        $gone = $this->json('PUT', "/api/events/{$id}/registrations/me/cart", ['cart' => true]);
        $this->assertSame(409, $gone->statusCode);
        $this->assertSame(['error' => 'events.no_cart_left'], $gone->json());

        $none = $this->json('PUT', "/api/events/{$noCarts}/registrations/me/cart", ['cart' => true]);
        $this->assertSame(409, $none->statusCode);
        $this->assertSame(['error' => 'events.no_carts'], $none->json());

        $notRegistered = $this->json('PUT', '/api/events/' . $this->cup(2) . '/registrations/me/cart', ['cart' => true]);
        $this->assertSame(404, $notRegistered->statusCode);
    }

    public function testAdminSetsCartsAlsoWhenLockedButWithinTheLimit(): void
    {
        $janeId = $this->member();
        $bobId = $this->member('bob', 'Bob', 'B');
        $id = $this->cup(1);
        DB::$events->register($id, $janeId, '', false);
        DB::$events->register($id, $bobId, '', false);
        DB::$events->lock($id);
        $this->apiLoginAs('admin', 'Admin123!');

        $take = $this->json('PUT', "/api/events/{$id}/registrations/{$janeId}/cart", ['cart' => true]);
        $this->assertSame(200, $take->statusCode);
        $rows = array_column($take->json()['registrations'], 'cart', 'name');
        $this->assertTrue($rows['Jane Doe']);

        $full = $this->json('PUT', "/api/events/{$id}/registrations/{$bobId}/cart", ['cart' => true]);
        $this->assertSame(409, $full->statusCode);
        $this->assertSame(['error' => 'events.no_cart_left'], $full->json());

        $notRegistered = $this->json('PUT', "/api/events/{$id}/registrations/999999/cart", ['cart' => true]);
        $this->assertSame(404, $notRegistered->statusCode);
    }

    public function testAdminAddsAMemberWithACart(): void
    {
        $janeId = $this->member();
        $id = $this->cup(2);
        $this->apiLoginAs('admin', 'Admin123!');

        $response = $this->json('POST', "/api/events/{$id}/registrations/{$janeId}", ['comment' => '', 'cart' => true]);

        $this->assertSame(200, $response->statusCode);
        $this->assertTrue($response->json()['registrations'][0]['cart']);
        $this->assertSame(1, $response->json()['event']['cartsAvailable']);
    }

    public function testMembersCannotUseTheAdminCartRoute(): void
    {
        $janeId = $this->member();
        $id = $this->cup(2);
        DB::$events->register($id, $janeId, '', false);
        $this->apiLoginAs('jane', 'Pass123!');

        $this->assertSame(403, $this->json('PUT', "/api/events/{$id}/registrations/{$janeId}/cart", ['cart' => true])->statusCode);
    }

    public function testExportHasACartColumnOnlyWhenCartsAreOffered(): void
    {
        $janeId = $this->member();
        $withCarts = $this->cup(2);
        $without = $this->cup(null);
        DB::$events->register($withCarts, $janeId, '', true);
        DB::$events->register($without, $janeId, '', false);
        $this->apiLoginAs('admin', 'Admin123!');

        $lines = explode("\r\n", $this->json('GET', "/api/events/{$withCarts}/export")->body);
        $this->assertStringEndsWith(',"Cart"', $lines[0]);
        $this->assertStringEndsWith(',"Ja"', $lines[1]);

        $plain = explode("\r\n", $this->json('GET', "/api/events/{$without}/export")->body);
        $this->assertStringNotContainsString('Cart', $plain[0]);
    }
}
