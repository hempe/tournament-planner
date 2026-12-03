<?php

declare(strict_types=1);

namespace TP\Models;

use Exception;
use mysqli;

/**
 * "Angemeldet bleiben" tokens, one per device. Only the SHA-256 of the secret is stored; the cookie holds
 * "selector:secret". Rows go away with the user (foreign key), on logout, on a password change and when they expire.
 */
final class RememberTokenRepository
{
    public function __construct(private readonly mysqli $conn)
    {
    }

    public function create(int $userId, string $selector, string $tokenHash, \DateTimeImmutable $expiresAt): void
    {
        $expires = $expiresAt->format('Y-m-d H:i:s');
        $stmt = $this->prepare('INSERT INTO remember_tokens (user_id, selector, token_hash, expires_at) VALUES (?, ?, ?, ?)');
        $stmt->bind_param('isss', $userId, $selector, $tokenHash, $expires);
        $stmt->execute();
        $stmt->close();
    }

    /** @return array{userId: int, tokenHash: string, expiresAt: \DateTimeImmutable}|null */
    public function find(string $selector): ?array
    {
        $stmt = $this->prepare('SELECT user_id, token_hash, expires_at FROM remember_tokens WHERE selector = ?');
        $stmt->bind_param('s', $selector);
        $stmt->execute();
        $row = $stmt->get_result()->fetch_assoc();
        $stmt->close();

        if (!is_array($row)) {
            return null;
        }
        return [
            'userId' => (int) $row['user_id'],
            'tokenHash' => (string) $row['token_hash'],
            'expiresAt' => new \DateTimeImmutable((string) $row['expires_at']),
        ];
    }

    public function extend(string $selector, \DateTimeImmutable $expiresAt): void
    {
        $expires = $expiresAt->format('Y-m-d H:i:s');
        $stmt = $this->prepare('UPDATE remember_tokens SET expires_at = ? WHERE selector = ?');
        $stmt->bind_param('ss', $expires, $selector);
        $stmt->execute();
        $stmt->close();
    }

    public function delete(string $selector): void
    {
        $stmt = $this->prepare('DELETE FROM remember_tokens WHERE selector = ?');
        $stmt->bind_param('s', $selector);
        $stmt->execute();
        $stmt->close();
    }

    /** All devices of a user (password change, suspected stolen cookie). */
    public function deleteForUser(int $userId): void
    {
        $stmt = $this->prepare('DELETE FROM remember_tokens WHERE user_id = ?');
        $stmt->bind_param('i', $userId);
        $stmt->execute();
        $stmt->close();
    }

    public function countForUser(int $userId): int
    {
        $stmt = $this->prepare('SELECT COUNT(*) AS n FROM remember_tokens WHERE user_id = ?');
        $stmt->bind_param('i', $userId);
        $stmt->execute();
        $row = $stmt->get_result()->fetch_assoc();
        $stmt->close();
        return (int) ($row['n'] ?? 0);
    }

    private function prepare(string $sql): \mysqli_stmt
    {
        $stmt = $this->conn->prepare($sql);
        if (!$stmt) {
            throw new Exception('Prepare statement failed: ' . $this->conn->error);
        }
        return $stmt;
    }
}
