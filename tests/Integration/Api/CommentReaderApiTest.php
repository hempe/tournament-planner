<?php

declare(strict_types=1);

namespace TP\Tests\Integration\Api;

use TP\Models\DB;
use TP\Tests\Integration\IntegrationTestCase;

/** The "Kommentare lesen" role: members with it see everyone's registration comments on the tournament page. */
class CommentReaderApiTest extends IntegrationTestCase
{
    private int $eventId;
    private int $janeId;

    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanDatabase();
        $this->janeId = DB::$users->create('jane', 'Pass123!', firstName: 'Jane', lastName: 'Doe');
        $bobId = DB::$users->create('bob', 'Pass123!', firstName: 'Bob', lastName: 'Builder');
        $this->eventId = DB::$events->add('Cup', '2099-06-01', 10);
        DB::$events->register($this->eventId, $bobId, 'Bringe Schläger mit');
        DB::$guests->add($this->eventId, true, 'Gus', 'Guest', null, null, 'Vegetarier');
    }

    /** @return array{0: array<string, ?string>, 1: array<string, ?string>} participant and guest comments by name */
    private function commentsSeenBy(string $username, string $password): array
    {
        $this->apiLoginAs($username, $password);
        $body = $this->json('GET', "/api/events/{$this->eventId}")->json();
        return [
            array_column($body['participants'], 'comment', 'name'),
            array_column(
                array_map(fn($g) => ['name' => $g['firstName'] . ' ' . $g['lastName'], 'comment' => $g['comment']], $body['guests']),
                'comment',
                'name'
            ),
        ];
    }

    public function testMembersDoNotSeeOtherPeoplesComments(): void
    {
        [$participants, $guests] = $this->commentsSeenBy('jane', 'Pass123!');

        $this->assertSame(['Bob Builder' => null], $participants);
        $this->assertSame(['Gus Guest' => null], $guests);
    }

    public function testCommentReadersAndAdminsSeeAllComments(): void
    {
        DB::$users->setCommentReader($this->janeId, true);

        [$participants, $guests] = $this->commentsSeenBy('jane', 'Pass123!');
        $this->assertSame(['Bob Builder' => 'Bringe Schläger mit'], $participants);
        $this->assertSame(['Gus Guest' => 'Vegetarier'], $guests);

        $_SESSION = [];
        [$participants] = $this->commentsSeenBy('admin', 'Admin123!');
        $this->assertSame(['Bob Builder' => 'Bringe Schläger mit'], $participants);
    }

    public function testRoleChangeAppliesWithoutLoggingInAgain(): void
    {
        $this->apiLoginAs('jane', 'Pass123!');
        $url = "/api/events/{$this->eventId}";
        $this->assertNull($this->json('GET', $url)->json()['participants'][0]['comment']);

        DB::$users->setCommentReader($this->janeId, true);
        $this->assertSame('Bringe Schläger mit', $this->json('GET', $url)->json()['participants'][0]['comment']);

        DB::$users->setCommentReader($this->janeId, false);
        $this->assertNull($this->json('GET', $url)->json()['participants'][0]['comment']);
    }

    public function testAdminGrantsAndRevokesTheRole(): void
    {
        $this->apiLoginAs('admin', 'Admin123!');

        $granted = $this->json('PUT', "/api/users/{$this->janeId}/comment-reader");
        $this->assertSame(200, $granted->statusCode);
        $this->assertTrue($granted->json()['commentReader']);
        $this->assertTrue(DB::$users->get($this->janeId)->commentReader);

        $revoked = $this->json('DELETE', "/api/users/{$this->janeId}/comment-reader");
        $this->assertSame(200, $revoked->statusCode);
        $this->assertFalse($revoked->json()['commentReader']);
        $this->assertFalse(DB::$users->get($this->janeId)->commentReader);

        $unknown = $this->json('PUT', '/api/users/999999/comment-reader');
        $this->assertSame(404, $unknown->statusCode);
    }

    public function testOnlyAdminsGrantTheRole(): void
    {
        $this->apiLoginAs('jane', 'Pass123!');

        $this->assertSame(403, $this->json('PUT', "/api/users/{$this->janeId}/comment-reader")->statusCode);
        $this->assertSame(403, $this->json('DELETE', "/api/users/{$this->janeId}/comment-reader")->statusCode);
        $this->assertFalse(DB::$users->get($this->janeId)->commentReader);
    }

    public function testUserListShowsTheRole(): void
    {
        DB::$users->setCommentReader($this->janeId, true);
        $this->apiLoginAs('admin', 'Admin123!');

        $users = array_column($this->json('GET', '/api/users')->json(), 'commentReader', 'username');

        $this->assertTrue($users['jane']);
        $this->assertFalse($users['bob']);
    }
}
