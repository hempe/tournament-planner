<?php

declare(strict_types=1);

namespace TP\Core;

use TP\Models\DB;
use TP\Models\User;

/**
 * "Angemeldet bleiben": a long-lived cookie that logs the member back in when the PHP session is gone (expired,
 * cleaned up by the host, browser closed). Most members are 60+ and use their own phone; logging in on every visit
 * was the main annoyance.
 *
 * Cookie `tp_remember` = "selector:secret" (httpOnly, 1 year, renewed on every restore). The database keeps the
 * selector and the SHA-256 of the secret only. A known selector with a wrong secret means the cookie was copied:
 * all of that member's tokens are deleted. Logout deletes the device's token, a password change all of them.
 *
 * Cookie changes are collected here and added to the API response by Application (they happen before and inside
 * the controllers).
 */
final class RememberMe
{
    public const COOKIE = 'tp_remember';
    public const LIFETIME_DAYS = 365;

    /** @var array{value: string, expires: int}|null */
    private static ?array $pending = null;

    /** Start of every request (static state survives between requests in tests). */
    public static function reset(): void
    {
        self::$pending = null;
    }

    /** After a successful login with the box ticked: a new token for this device. */
    public static function issue(int $userId): void
    {
        $selector = bin2hex(random_bytes(12));
        $secret = bin2hex(random_bytes(32));
        $expires = self::expiry();
        DB::$rememberTokens->create($userId, $selector, hash('sha256', $secret), $expires);
        self::$pending = ['value' => $selector . ':' . $secret, 'expires' => $expires->getTimestamp()];
    }

    /**
     * No logged-in session but a cookie: log the member in again (fresh from the database, so admin rights and a
     * deleted account apply at once) and extend the token. Any problem clears the cookie.
     */
    public static function restore(): void
    {
        if (User::loggedIn()) {
            return;
        }
        $parsed = self::parse($_COOKIE[self::COOKIE] ?? null);
        if ($parsed === null) {
            if (isset($_COOKIE[self::COOKIE])) {
                self::clearCookie();
            }
            return;
        }
        [$selector, $secret] = $parsed;

        $token = DB::$rememberTokens->find($selector);
        if ($token === null) {
            self::clearCookie();
            return;
        }
        if (!hash_equals($token['tokenHash'], hash('sha256', $secret))) {
            // Known selector, wrong secret: the cookie was copied or tampered with
            DB::$rememberTokens->deleteForUser($token['userId']);
            self::clearCookie();
            return;
        }
        if ($token['expiresAt'] < new \DateTimeImmutable()) {
            DB::$rememberTokens->delete($selector);
            self::clearCookie();
            return;
        }
        $user = DB::$users->get($token['userId']);
        if ($user === null) {
            DB::$rememberTokens->delete($selector);
            self::clearCookie();
            return;
        }

        if (session_status() === PHP_SESSION_ACTIVE) {
            session_regenerate_id(true);
        }
        User::setCurrent($user);

        $expires = self::expiry();
        DB::$rememberTokens->extend($selector, $expires);
        self::$pending = ['value' => $selector . ':' . $secret, 'expires' => $expires->getTimestamp()];
    }

    /** Logout or a new login on this device: drop this device's token and cookie. */
    public static function forget(): void
    {
        $parsed = self::parse($_COOKIE[self::COOKIE] ?? null);
        if ($parsed !== null) {
            DB::$rememberTokens->delete($parsed[0]);
        }
        if (isset($_COOKIE[self::COOKIE]) || self::$pending !== null) {
            self::clearCookie();
        }
    }

    /** Adds the pending cookie change (if any) to the response. */
    public static function applyTo(Response $response): Response
    {
        if (self::$pending === null) {
            return $response;
        }
        return $response->withCookie(
            self::COOKIE,
            self::$pending['value'],
            secure: (bool) Config::getInstance()->get('app.secure', false),
            expires: self::$pending['expires'],
        );
    }

    /** @return array{0: string, 1: string}|null [selector, secret] */
    private static function parse(mixed $cookie): ?array
    {
        if (!is_string($cookie) || preg_match('/^([a-f0-9]{24}):([a-f0-9]{64})$/', $cookie, $m) !== 1) {
            return null;
        }
        return [$m[1], $m[2]];
    }

    private static function clearCookie(): void
    {
        self::$pending = ['value' => '', 'expires' => 1];
    }

    private static function expiry(): \DateTimeImmutable
    {
        return new \DateTimeImmutable('+' . self::LIFETIME_DAYS . ' days');
    }
}
