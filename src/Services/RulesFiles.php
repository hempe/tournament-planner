<?php

declare(strict_types=1);

namespace TP\Services;

/**
 * The rules PDF of a tournament (fun tournaments with special play formats, big tournaments): one file per tournament,
 * uploaded by an admin, readable by everyone (GET /api/events/{id}/rules).
 *
 * Stored as storage/uploads/rules/<id>.pdf – outside the web root's served files (.htaccess blocks /storage) and not
 * part of a release, so uploading a new version never overwrites it. Tests use $_ENV['RULES_DIR'].
 */
final class RulesFiles
{
    public const MAX_MB = 10;

    public static function exists(int $eventId): bool
    {
        return is_file(self::path($eventId));
    }

    public static function path(int $eventId): string
    {
        return self::directory() . "/{$eventId}.pdf";
    }

    /**
     * Saves an uploaded file ($_FILES entry) as the tournament's rules, replacing an older one.
     *
     * @param array{error?: int, tmp_name?: string, size?: int}|null $file
     * @return string|null the i18n key of the problem, null when saved
     */
    public static function store(int $eventId, ?array $file): ?string
    {
        $tmp = (string) ($file['tmp_name'] ?? '');
        if ($file === null || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || !is_file($tmp)) {
            // Too large for PHP's limits ends here too (the upload never arrives)
            return 'events.rules_upload_failed';
        }
        if ((int) ($file['size'] ?? filesize($tmp)) > self::MAX_MB * 1024 * 1024) {
            return 'events.rules_upload_failed';
        }
        $head = (string) file_get_contents($tmp, false, null, 0, 5);
        if (!str_starts_with($head, '%PDF')) {
            return 'events.rules_not_pdf';
        }

        $dir = self::directory();
        if (!is_dir($dir) && !@mkdir($dir, 0775, true) && !is_dir($dir)) {
            return 'events.rules_upload_failed';
        }
        // Write next to the target, then rename: a reader never sees half a file
        $partial = $dir . "/{$eventId}.pdf.part";
        $moved = is_uploaded_file($tmp)
            ? move_uploaded_file($tmp, $partial)
            // Integration tests can't create real uploads
            : (($_ENV['APP_ENV'] ?? '') === 'testing' && copy($tmp, $partial));
        if (!$moved || !rename($partial, self::path($eventId))) {
            @unlink($partial);
            return 'events.rules_upload_failed';
        }
        return null;
    }

    public static function delete(int $eventId): void
    {
        if (self::exists($eventId)) {
            unlink(self::path($eventId));
        }
    }

    /** The upload limit in MB the server really accepts (PHP's limits may be lower than ours). */
    public static function maxMb(): int
    {
        $limits = [self::MAX_MB];
        foreach (['upload_max_filesize', 'post_max_size'] as $setting) {
            $bytes = self::bytes((string) ini_get($setting));
            if ($bytes > 0) {
                $limits[] = max(1, intdiv($bytes, 1024 * 1024));
            }
        }
        return min($limits);
    }

    private static function bytes(string $value): int
    {
        $value = trim($value);
        $number = (int) $value;
        return match (strtolower(substr($value, -1))) {
            'g' => $number * 1024 * 1024 * 1024,
            'm' => $number * 1024 * 1024,
            'k' => $number * 1024,
            default => $number,
        };
    }

    private static function directory(): string
    {
        $dir = $_ENV['RULES_DIR'] ?? '';
        return is_string($dir) && $dir !== '' ? $dir : __DIR__ . '/../../storage/uploads/rules';
    }
}
