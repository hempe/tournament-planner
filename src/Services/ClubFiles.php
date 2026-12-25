<?php

declare(strict_types=1);

namespace TP\Services;

use TP\Core\Flavor;

/**
 * Start list and results PDFs from the club's own tournament calendar (El Faro: flavor.json "resultsTable").
 *
 * The club publishes them per month in a table (date, tournament, "Startliste", "Resultate"). Its server sends the PDFs
 * as forced downloads, which the installed app's in-app browser can't open ("blank" page) – so the app shows its own
 * buttons and passes the PDF through with "inline" (see EventsController::clubFile).
 *
 * Matched by date only (one club tournament per day; the names differ from ours). The month table is cached for
 * 30 minutes; when the club site can't be reached, the last table is kept and the next try waits 5 minutes. Only URLs
 * read from that table on the configured host are ever fetched.
 */
final class ClubFiles
{
    /** Our key => the column of the club table (views-field-field-<column>) */
    public const KINDS = ['startlist' => 'startliste', 'results' => 'resultate'];

    private const TTL = 1800;
    private const RETRY = 300;
    private const TIMEOUT = 6;

    /** Tests: replaces the HTTP GET (url => body, null when it failed). */
    public static ?\Closure $fetch = null;
    /** Tests: replaces the clock. */
    public static ?\Closure $clock = null;

    public static function now(): int
    {
        return self::$clock !== null ? (self::$clock)() : time();
    }

    public static function enabled(): bool
    {
        return Flavor::resultsTable() !== null;
    }

    /**
     * The club's PDF URLs for the tournament on that day (Y-m-d).
     *
     * @return array{startlist: ?string, results: ?string}
     */
    public static function forDate(string $date): array
    {
        $none = ['startlist' => null, 'results' => null];
        $table = Flavor::resultsTable();
        if ($table === null || !preg_match('/^(\d{4})-(\d{2})-\d{2}$/', $date, $m)) {
            return $none;
        }

        return self::month($table, (int) $m[1], (int) $m[2])[$date] ?? $none;
    }

    /** The PDF behind a URL from forDate(); null when the club site doesn't deliver a PDF. */
    public static function pdf(string $url): ?string
    {
        $body = self::get($url);
        return $body !== null && str_starts_with($body, '%PDF') ? $body : null;
    }

    /**
     * Rows of the club's month table, by date. A day with several rows keeps the first one with files.
     *
     * @return array<string, array{startlist: ?string, results: ?string}>
     */
    public static function parse(string $html, string $tableUrl): array
    {
        $parts = parse_url($tableUrl);
        $origin = ($parts['scheme'] ?? 'https') . '://' . ($parts['host'] ?? '');
        $rows = [];
        preg_match_all('#<tr[^>]*>(.*?)</tr>#s', $html, $trs);
        foreach ($trs[1] as $tr) {
            if (!preg_match('#views-field-field-datum[^>]*>.*?(\d{2})\.(\d{2})\.(\d{4})#s', $tr, $d)) {
                continue;
            }
            $date = "$d[3]-$d[2]-$d[1]";
            $files = [];
            foreach (self::KINDS as $key => $column) {
                $files[$key] = null;
                if (preg_match('#views-field-field-' . $column . '[^>]*>(.*?)</td>#s', $tr, $cell)
                    && preg_match('#href="([^"]+)"#', $cell[1], $href)) {
                    $files[$key] = self::sameHost(html_entity_decode($href[1], ENT_QUOTES | ENT_HTML5), $origin);
                }
            }
            $hasFiles = $files['startlist'] !== null || $files['results'] !== null;
            $known = $rows[$date] ?? null;
            if ($known === null || ($hasFiles && $known['startlist'] === null && $known['results'] === null)) {
                $rows[$date] = $files;
            }
        }
        return $rows;
    }

    /** Relative links get the club's origin; links to any other host are dropped. */
    private static function sameHost(string $href, string $origin): ?string
    {
        if (str_starts_with($href, '/') && !str_starts_with($href, '//')) {
            return $origin . $href;
        }
        return str_starts_with($href, $origin . '/') ? $href : null;
    }

    /** @return array<string, array{startlist: ?string, results: ?string}> */
    private static function month(string $table, int $year, int $month): array
    {
        $now = self::$clock !== null ? (self::$clock)() : time();
        $file = self::directory() . sprintf('/club-files-%s-%04d-%02d.json', md5($table), $year, $month);
        $cached = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
        if (is_array($cached) && $now - (int) $cached['fetched'] < ($cached['ok'] ? self::TTL : self::RETRY)) {
            return $cached['rows'];
        }

        $query = http_build_query(['field_datum_value' => ['value' => ['month' => $month, 'year' => $year]]]);
        $html = self::get($table . (str_contains($table, '?') ? '&' : '?') . $query);
        $rows = $html === null ? (is_array($cached) ? $cached['rows'] : []) : self::parse($html, $table);
        if (is_dir(self::directory()) || @mkdir(self::directory(), 0775, true)) {
            @file_put_contents($file, json_encode(['fetched' => $now, 'ok' => $html !== null, 'rows' => $rows]), LOCK_EX);
        }
        return $rows;
    }

    /** Cache folder for everything read from the club site (also ClubNews). */
    public static function directory(): string
    {
        $dir = $_ENV['CLUB_FILES_DIR'] ?? '';
        return is_string($dir) && $dir !== '' ? $dir : __DIR__ . '/../../storage/cache/club-files';
    }

    /** GET on the club site (also ClubNews); null when it failed. Tests replace it via $fetch. */
    public static function get(string $url): ?string
    {
        // E2E stack (.env CLUB_SITE_OFFLINE=1): never ask the real club site – no banner, no start lists
        if (filter_var($_ENV['CLUB_SITE_OFFLINE'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
            return null;
        }
        if (self::$fetch !== null) {
            return (self::$fetch)($url);
        }
        // @codeCoverageIgnoreStart – the real request (tests replace it via $fetch)
        if (function_exists('curl_init')) {
            $curl = curl_init($url);
            curl_setopt_array($curl, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_FOLLOWLOCATION => true,
                CURLOPT_MAXREDIRS => 3,
                CURLOPT_CONNECTTIMEOUT => self::TIMEOUT,
                CURLOPT_TIMEOUT => self::TIMEOUT * 2,
                CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; TournamentPlanner)',
                CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
            ]);
            $body = curl_exec($curl);
            $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
            return is_string($body) && $status === 200 ? $body : null;
        }
        // without ignore_errors, an error status (404, 500 …) makes file_get_contents return false
        $context = stream_context_create(['http' => [
            'timeout' => self::TIMEOUT * 2,
            'user_agent' => 'Mozilla/5.0 (compatible; TournamentPlanner)',
        ]]);
        $body = @file_get_contents($url, false, $context);
        return is_string($body) ? $body : null;
        // @codeCoverageIgnoreEnd
    }
}
