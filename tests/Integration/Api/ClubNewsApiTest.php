<?php

declare(strict_types=1);

namespace TP\Tests\Integration\Api;

use TP\Core\Flavor;
use TP\Models\DB;
use TP\Services\ClubFiles;
use TP\Services\ClubNews;
use TP\Tests\Integration\IntegrationTestCase;

/** The club's newest news post for the start page banner (El Faro), and the photos link per tournament. */
class ClubNewsApiTest extends IntegrationTestCase
{
    private const NEWS = 'https://club.example/de/aktuelles';

    private string $cacheDir;
    /** @var array<string, ?string> */
    private array $web = [];
    private int $fetches = 0;
    private int $now = 1_800_000_000;

    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanDatabase();
        $this->cacheDir = sys_get_temp_dir() . '/tp-clubnews-' . bin2hex(random_bytes(6));
        $_ENV['CLUB_FILES_DIR'] = $this->cacheDir;
        Flavor::override(['newsUrl' => self::NEWS]);
        ClubFiles::$fetch = function (string $url): ?string {
            $this->fetches++;
            return $this->web[$url] ?? null;
        };
        ClubFiles::$clock = fn(): int => $this->now;
    }

    protected function tearDown(): void
    {
        ClubFiles::$fetch = null;
        ClubFiles::$clock = null;
        foreach (glob($this->cacheDir . '/*') ?: [] as $file) {
            unlink($file);
        }
        @rmdir($this->cacheDir);
        unset($_ENV['CLUB_FILES_DIR']);
        parent::tearDown();
    }

    private static function page(string ...$posts): string
    {
        $rows = '';
        foreach ($posts as $i => $post) {
            [$href, $title] = explode('|', $post);
            $rows .= '<div class="row"><div class="pi-news-date"> 1' . $i . ' <span>Dez.</span></div>'
                . '<div class="title-member pi-margin-bottom-5"> <a href="' . $href . '">' . $title . '</a> </div>'
                . '<div><a href="' . $href . '" class=" btn pi-btn">Weiterlesen</a></div></div>';
        }
        return '<div class="view-content">' . $rows . '</div>';
    }

    public function testTheNewestPostWithAbsoluteLinkPublicAndCached(): void
    {
        $this->web[self::NEWS] = self::page('/de/copa-2026-weihnachtsfeier|COPA 2026 &amp; WEIHNACHTSFEIER', '/de/vorbericht|VORBERICHT');

        // public: guests see the banner too
        $data = $this->json('GET', '/api/club-news')->json();
        $this->assertSame(['title' => 'COPA 2026 & WEIHNACHTSFEIER', 'url' => 'https://club.example/de/copa-2026-weihnachtsfeier'], $data['latest']);

        $this->now += 1799;
        $this->json('GET', '/api/club-news');
        $this->assertSame(1, $this->fetches);

        // a newer post after the half hour
        $this->now += 2;
        $this->web[self::NEWS] = self::page('/de/neu|NEUES TURNIER', '/de/copa-2026-weihnachtsfeier|COPA');
        $this->assertSame('https://club.example/de/neu', $this->json('GET', '/api/club-news')->json()['latest']['url']);
    }

    public function testSiteDownKeepsTheLastPostOrNone(): void
    {
        $this->assertNull($this->json('GET', '/api/club-news')->json()['latest']);

        $this->now += 301;
        $this->web[self::NEWS] = self::page('/de/a|A');
        $this->assertSame('A', $this->json('GET', '/api/club-news')->json()['latest']['title']);
        $this->now += 1801;
        $this->web = [];
        $this->assertSame('A', $this->json('GET', '/api/club-news')->json()['latest']['title']);
    }

    public function testOfflineSwitchNeverAsksTheClubSite(): void
    {
        $this->web[self::NEWS] = self::page('/de/a|A');
        $_ENV['CLUB_SITE_OFFLINE'] = '1';
        try {
            $this->assertNull($this->json('GET', '/api/club-news')->json()['latest']);
            $this->assertSame(0, $this->fetches);
        } finally {
            unset($_ENV['CLUB_SITE_OFFLINE']);
        }
    }

    public function testForeignLinksAndUnknownPagesGiveNoBanner(): void
    {
        $this->assertNull(ClubNews::parse(self::page('https://evil.example/x|X'), self::NEWS));
        $this->assertNull(ClubNews::parse('<html>Wartung</html>', self::NEWS));
        $this->assertSame('https://club.example/de/x', ClubNews::parse(self::page('https://club.example/de/x|X'), self::NEWS)['url']);
    }

    public function testFlavourWithoutNewsPage(): void
    {
        Flavor::override(['newsUrl' => null]);
        $this->assertSame(404, $this->json('GET', '/api/club-news')->statusCode);
        $this->assertSame(0, $this->fetches);
        Flavor::reset();
        $root = dirname(__DIR__, 3) . '/frontend/flavors';
        $this->assertStringStartsWith('https://www.golfelfaro.es/', Flavor::parse("$root/elfaro/flavor.json")['newsUrl']);
        $this->assertNull(Flavor::parse("$root/amigos/flavor.json")['newsUrl']);
    }

    public function testAdminLinksTheTournamentsPhotos(): void
    {
        $this->apiLoginAs('admin', 'Admin123!');
        $body = ['name' => 'Copa', 'date' => '2099-06-04', 'capacity' => 10, 'mixed' => true, 'description' => null,
            'priceMembers' => null, 'priceGuests' => null, 'registrationClose' => null];

        $created = $this->json('POST', '/api/events', $body + ['photosUrl' => ' https://www.golfelfaro.es/de/galleries?x=1&y=2 '])->json();
        $id = $created['event']['id'];
        $this->assertSame('https://www.golfelfaro.es/de/galleries?x=1&y=2', $created['event']['photosUrl']);

        $this->assertSame('https://www.golfelfaro.es/de/galleries?x=1&y=2', $this->json('GET', "/api/events/{$id}/guest-info")->json()['photosUrl']);

        $invalid = $this->json('PUT', "/api/events/{$id}", $body + ['photosUrl' => 'javascript:alert(1)']);
        $this->assertSame(422, $invalid->statusCode);
        $this->assertSame('events.photos_url_invalid', $invalid->json()['fields']['photosUrl']['key']);

        $cleared = $this->json('PUT', "/api/events/{$id}", $body + ['photosUrl' => ''])->json();
        $this->assertNull($cleared['event']['photosUrl']);
        $this->assertNull(DB::$events->get($id, 0)->photosUrl);
    }
}
