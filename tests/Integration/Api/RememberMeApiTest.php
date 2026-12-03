<?php

declare(strict_types=1);

namespace TP\Tests\Integration\Api;

use TP\Core\RememberMe;
use TP\Models\DB;
use TP\Tests\Integration\IntegrationTestCase;

/** "Angemeldet bleiben": long-lived device token that restores the login when the session is gone. */
class RememberMeApiTest extends IntegrationTestCase
{
    private int $janeId;

    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanDatabase();
        $this->janeId = DB::$users->create('jane', 'Pass123!', firstName: 'Jane', lastName: 'Doe');
    }

    /** Login (remember defaults to true) and return the cookie value the browser would keep. */
    private function loginRemembered(?bool $remember = null): ?string
    {
        $this->json('GET', '/api/auth/me');
        $body = ['username' => 'jane', 'password' => 'Pass123!'];
        if ($remember !== null) {
            $body['remember'] = $remember;
        }
        $response = $this->json('POST', '/api/auth/login', $body);
        $this->assertSame(200, $response->statusCode);
        return $response->cookies[RememberMe::COOKIE]['value'] ?? null;
    }

    /** The session is gone (expired, browser closed); only the cookie is left. */
    private function newSessionWithCookie(string $cookie): void
    {
        $_SESSION = [];
        $_COOKIE = [RememberMe::COOKIE => $cookie];
    }

    public function testLoginSetsALongLivedHttpOnlyCookieByDefault(): void
    {
        $this->json('GET', '/api/auth/me');
        $response = $this->json('POST', '/api/auth/login', ['username' => 'jane', 'password' => 'Pass123!']);

        $cookie = $response->cookies[RememberMe::COOKIE];
        $this->assertMatchesRegularExpression('/^[a-f0-9]{24}:[a-f0-9]{64}$/', $cookie['value']);
        $this->assertTrue($cookie['httponly']);
        $this->assertGreaterThan(time() + 300 * 86400, $cookie['expires']);
        $this->assertSame(1, DB::$rememberTokens->countForUser($this->janeId));
    }

    public function testTheSecretIsNotStoredInPlainText(): void
    {
        $cookie = $this->loginRemembered();
        [$selector, $secret] = explode(':', (string) $cookie);

        $token = DB::$rememberTokens->find($selector);
        $this->assertNotNull($token);
        $this->assertSame(hash('sha256', $secret), $token['tokenHash']);
        $this->assertNotSame($secret, $token['tokenHash']);
    }

    public function testUntickedBoxSetsNoCookie(): void
    {
        $cookie = $this->loginRemembered(false);

        $this->assertNull($cookie);
        $this->assertSame(0, DB::$rememberTokens->countForUser($this->janeId));
    }

    public function testCookieRestoresTheLoginWhenTheSessionIsGone(): void
    {
        $cookie = (string) $this->loginRemembered();
        $this->newSessionWithCookie($cookie);

        $response = $this->json('GET', '/api/auth/me');

        $this->assertSame('jane', $response->json()['user']['username']);
        $this->assertSame($this->janeId, $_SESSION['user_id']);
        // renewed for another year, same value
        $this->assertSame($cookie, $response->cookies[RememberMe::COOKIE]['value']);
        $this->assertGreaterThan(time() + 300 * 86400, $response->cookies[RememberMe::COOKIE]['expires']);
    }

    public function testRestoreLoadsRightsFreshFromTheDatabase(): void
    {
        $cookie = (string) $this->loginRemembered();
        DB::$users->setAdmin($this->janeId, true);
        $this->newSessionWithCookie($cookie);

        $this->assertTrue($this->json('GET', '/api/auth/me')->json()['user']['isAdmin']);
    }

    public function testRestoredLoginCanPostWithTheNewCsrfToken(): void
    {
        $cookie = (string) $this->loginRemembered();
        $this->newSessionWithCookie($cookie);
        $this->json('GET', '/api/auth/me');

        $this->assertSame(204, $this->json('POST', '/api/auth/logout')->statusCode);
    }

    public function testWrongSecretDeletesAllTokensOfTheMember(): void
    {
        $cookie = (string) $this->loginRemembered();
        $this->loginRemembered(); // second device
        $this->assertSame(2, DB::$rememberTokens->countForUser($this->janeId));
        [$selector] = explode(':', $cookie);
        $this->newSessionWithCookie($selector . ':' . str_repeat('0', 64));

        $response = $this->json('GET', '/api/auth/me');

        $this->assertNull($response->json()['user']);
        $this->assertSame(0, DB::$rememberTokens->countForUser($this->janeId));
        $this->assertSame('', $response->cookies[RememberMe::COOKIE]['value']);
        $this->assertLessThan(time(), $response->cookies[RememberMe::COOKIE]['expires']);
    }

    public function testExpiredTokenIsDeletedAndDoesNotLogIn(): void
    {
        $cookie = (string) $this->loginRemembered();
        [$selector] = explode(':', $cookie);
        DB::$rememberTokens->extend($selector, new \DateTimeImmutable('-1 day'));
        $this->newSessionWithCookie($cookie);

        $response = $this->json('GET', '/api/auth/me');

        $this->assertNull($response->json()['user']);
        $this->assertNull(DB::$rememberTokens->find($selector));
        $this->assertSame('', $response->cookies[RememberMe::COOKIE]['value']);
    }

    public function testGarbageCookieIsClearedWithoutDatabaseLookup(): void
    {
        $this->newSessionWithCookie('not-a-token');

        $response = $this->json('GET', '/api/auth/me');

        $this->assertNull($response->json()['user']);
        $this->assertSame('', $response->cookies[RememberMe::COOKIE]['value']);
    }

    public function testLogoutDeletesOnlyThisDevicesToken(): void
    {
        $this->loginRemembered(); // other device
        $cookie = (string) $this->loginRemembered();
        $_COOKIE = [RememberMe::COOKIE => $cookie];

        $response = $this->json('POST', '/api/auth/logout');

        $this->assertSame(204, $response->statusCode);
        $this->assertSame(1, DB::$rememberTokens->countForUser($this->janeId));
        $this->assertNull(DB::$rememberTokens->find(explode(':', $cookie)[0]));
        $this->assertSame('', $response->cookies[RememberMe::COOKIE]['value']);

        // the cookie no longer logs in
        $this->newSessionWithCookie($cookie);
        $this->assertNull($this->json('GET', '/api/auth/me')->json()['user']);
    }

    public function testPasswordChangeLogsOutAllRememberedDevices(): void
    {
        $cookie = (string) $this->loginRemembered();

        DB::$users->setPassword($this->janeId, 'New123!x');

        $this->assertSame(0, DB::$rememberTokens->countForUser($this->janeId));
        $this->newSessionWithCookie($cookie);
        $this->assertNull($this->json('GET', '/api/auth/me')->json()['user']);
    }

    public function testDeletedUserTakesTheTokensWithIt(): void
    {
        $cookie = (string) $this->loginRemembered();

        DB::$users->delete($this->janeId);

        $this->assertNull(DB::$rememberTokens->find(explode(':', $cookie)[0]));
        $this->newSessionWithCookie($cookie);
        $this->assertNull($this->json('GET', '/api/auth/me')->json()['user']);
    }

    public function testANewLoginOnTheSameDeviceReplacesItsToken(): void
    {
        $first = (string) $this->loginRemembered();
        $_COOKIE = [RememberMe::COOKIE => $first];
        $_SESSION = [];

        $second = (string) $this->loginRemembered();

        $this->assertNotSame($first, $second);
        $this->assertNull(DB::$rememberTokens->find(explode(':', $first)[0]));
        $this->assertSame(1, DB::$rememberTokens->countForUser($this->janeId));
    }

    public function testAnExistingSessionIsLeftAlone(): void
    {
        $cookie = (string) $this->loginRemembered();
        $_COOKIE = [RememberMe::COOKIE => $cookie];

        $response = $this->json('GET', '/api/auth/me');

        // logged in already: no restore, no cookie renewal
        $this->assertSame('jane', $response->json()['user']['username']);
        $this->assertArrayNotHasKey(RememberMe::COOKIE, $response->cookies);
    }
}
