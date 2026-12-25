<?php

declare(strict_types=1);

namespace TP\Services;

use TP\Core\Flavor;

/**
 * The newest post on the club's news page ("Aktuelles", El Faro: flavor.json "newsUrl") for the start page's banner.
 *
 * The page lists posts newest first (Drupal view, title link in `.title-member`). Its URL identifies the post – the app
 * remembers per device which one was opened and shows the banner again only for a newer one. Cached for 30 minutes
 * like the start lists; when the club site can't be reached the last post stays (next try after 5 minutes).
 */
final class ClubNews
{
    private const TTL = 1800;
    private const RETRY = 300;

    /** @return array{title: string, url: string}|null */
    public static function latest(): ?array
    {
        $page = Flavor::newsUrl();
        if ($page === null) {
            return null;
        }
        $now = ClubFiles::now();
        $file = ClubFiles::directory() . '/club-news-' . md5($page) . '.json';
        $cached = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
        if (is_array($cached) && $now - (int) $cached['fetched'] < ($cached['ok'] ? self::TTL : self::RETRY)) {
            return $cached['latest'];
        }

        $html = ClubFiles::get($page);
        $latest = $html === null ? ($cached['latest'] ?? null) : self::parse($html, $page);
        if (is_dir(ClubFiles::directory()) || @mkdir(ClubFiles::directory(), 0775, true)) {
            @file_put_contents($file, json_encode(['fetched' => $now, 'ok' => $html !== null, 'latest' => $latest]), LOCK_EX);
        }
        return $latest;
    }

    /** @return array{title: string, url: string}|null the first post of the list */
    public static function parse(string $html, string $pageUrl): ?array
    {
        if (!preg_match('#class="title-member[^"]*"[^>]*>\s*<a href="([^"]+)"[^>]*>(.*?)</a>#s', $html, $m)) {
            return null;
        }
        $parts = parse_url($pageUrl);
        $origin = ($parts['scheme'] ?? 'https') . '://' . ($parts['host'] ?? '');
        $href = html_entity_decode($m[1], ENT_QUOTES | ENT_HTML5);
        $url = str_starts_with($href, '/') && !str_starts_with($href, '//') ? $origin . $href : $href;
        $title = trim(preg_replace('/\s+/', ' ', html_entity_decode(strip_tags($m[2]), ENT_QUOTES | ENT_HTML5)));
        // Only links to the club's own site (the app opens it in the browser)
        if ($title === '' || !str_starts_with($url, $origin . '/')) {
            return null;
        }
        return ['title' => $title, 'url' => $url];
    }
}
