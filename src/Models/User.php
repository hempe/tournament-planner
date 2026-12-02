<?php

declare(strict_types=1);

namespace TP\Models;

use TP\Core\Security;

final class User
{
    public function __construct(
        public readonly int $id,
        public readonly string $username,
        public readonly bool $isAdmin,
        public readonly bool $male = true,
        public readonly ?string $rfeg = null,
        public readonly ?string $memberNumber = null,
        public readonly ?string $firstName = null,
        public readonly ?string $lastName = null,
        public readonly ?string $phone = null,
        public readonly ?float $handicap = null,
        public readonly ?int $priority = null,
        /** Role "Kommentare lesen" (admins can read comments anyway). */
        public readonly bool $commentReader = false,
    ) {
    }

    public function displayName(): string
    {
        $name = trim(($this->firstName ?? '') . ' ' . ($this->lastName ?? ''));
        return $name ?: $this->username;
    }

    public static function loggedIn(): bool
    {
        return isset($_SESSION['user_id']);
    }

    public static function admin(): bool
    {
        return (isset($_SESSION['is_admin']) && $_SESSION['is_admin'] == 1);
    }

    /**
     * Whether the logged-in user may read other people's registration comments: admins and the
     * "Kommentare lesen" role. Read from the database, so granting or revoking applies at once.
     */
    public static function canReadComments(): bool
    {
        if (self::admin()) {
            return true;
        }
        $id = self::id();
        return $id !== null && (\TP\Models\DB::$users->get((int) $id)?->commentReader ?? false);
    }

    public static function id(): ?int
    {
        return isset($_SESSION['user_id']) ? $_SESSION['user_id'] : null;
    }

    public static function setCurrent(User $user): void
    {
        $_SESSION['user_id'] = $user->id;
        $_SESSION['user_name'] = $user->username;
        $_SESSION['is_admin'] = $user->isAdmin;
        $_SESSION['male'] = $user->male;
    }

    public static function current(): ?User
    {
        if (!isset($_SESSION['user_id'])) {
            return null;
        }

        return new User(
            $_SESSION['user_id'],
            $_SESSION['user_name'],
            $_SESSION['is_admin'],
            $_SESSION['male'] ?? true,
        );
    }

    public static function canEdit(int $userId): bool
    {
        return self::admin() || $userId === self::id();
    }

    public static function authenticate(string $username, string $password): ?User
    {
        // Check if database is initialized
        if (!isset(\TP\Models\DB::$users)) {
            return null;
        }

        $userRepo = \TP\Models\DB::$users;
        [$user, $hashedPassword] = $userRepo->getWithPassword($username);
        if ($user === null) {
            // Not a login name: try "first last" / "last first", but never guess between several people
            $matches = $userRepo->findByName($username);
            if (count($matches) === 1) {
                [$user, $hashedPassword] = $matches[0];
            }
        }

        if ($user && $hashedPassword && \TP\Core\Security::getInstance()->verifyPassword($password, $hashedPassword)) {
            return $user;
        }

        return null;
    }

    public static function logout(): void
    {
        session_destroy();
    }
}