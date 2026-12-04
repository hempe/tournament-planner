<?php

declare(strict_types=1);

namespace TP\Tests\Integration\Api;

use TP\Core\Flavor;
use TP\Models\DB;
use TP\Services\ClubFiles;
use TP\Tests\Integration\IntegrationTestCase;

/**
 * El Faro: start list / results PDFs from the club's tournament calendar, matched by date and passed through "inline"
 * (the club sends them as forced downloads, which the installed app's in-app browser shows as a blank page).
 */
class ClubFilesApiTest extends IntegrationTestCase
{
    private const TABLE = 'https://club.example/de/turnierkalender-tabelle';
    private const PDF = "%PDF-1.4\nstart list";

    private string $cacheDir;
    /** @var list<string> */
    private array $fetched = [];
    /** @var array<string, ?string> url => body (null: the club site fails) */
    private array $web = [];
    private int $now = 1_800_000_000;

    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanDatabase();
        $this->cacheDir = sys_get_temp_dir() . '/tp-clubfiles-' . bin2hex(random_bytes(6));
        $_ENV['CLUB_FILES_DIR'] = $this->cacheDir;
        Flavor::override(['resultsTable' => self::TABLE]);
        ClubFiles::$fetch = function (string $url): ?string {
            $this->fetched[] = $url;
            return $this->web[$url] ?? null;
        };
        ClubFiles::$clock = fn(): int => $this->now;
        DB::$users->create('jane', 'Pass123!');
    }

    protected function tearDown(): void
    {
        ClubFiles::$fetch = null;
        ClubFiles::$clock = null;
        foreach (glob($this->cacheDir . '/*') ?: [] as $file) {
            unlink($file);
        }
        if (is_dir($this->cacheDir)) {
            rmdir($this->cacheDir);
        }
        unset($_ENV['CLUB_FILES_DIR']);
        parent::tearDown();
    }

    private static function monthUrl(int $month, int $year): string
    {
        return self::TABLE . '?' . http_build_query(['field_datum_value' => ['value' => ['month' => $month, 'year' => $year]]]);
    }

    private static function row(string $date, string $title, ?string $startlist, ?string $results): string
    {
        $cell = fn(string $column, ?string $href, string $label) => '<td class="views-field views-field-field-' . $column . '" >'
            . ($href === null ? '' : '<span class="file"><img class="file-icon" alt="PDF Icon" /> <a href="' . $href . '" type="application/pdf; length=1">' . $label . '</a></span>')
            . '</td>';
        return '<tr class="odd"><td class="views-field views-field-field-datum" ><span class="date-display-single">' . $date . '</span></td>'
            . '<td class="views-field views-field-title" ><strong>' . $title . '</strong></td>'
            . $cell('startliste', $startlist, 'Startliste') . $cell('resultate', $results, 'Resultate') . '</tr>';
    }

    /** November 2099 as the club publishes it (Drupal views table; links relative, &amp; in the query). */
    private function publishNovember(): void
    {
        $this->web[self::monthUrl(11, 2099)] = '<table class="views-table"><thead><tr><th>Datum</th><th>Turnier</th><th>Startliste</th><th>Resultate</th></tr></thead><tbody>'
            . self::row('05.11.2099', 'DAMEN UND HERRENTAG 05/11/99', '/de/file/1/download?token=a&amp;x=1', '/de/file/2/download?token=b')
            . self::row('07.11.2099', 'COPA BIENVENIDA 07/11/99', '/de/file/3/download?token=c', null)
            . self::row('12.11.2099', 'DAMEN UND HERRENTAG 12/11/99', 'https://evil.example/x.pdf', null)
            . '</tbody></table>';
        $this->web['https://club.example/de/file/1/download?token=a&x=1'] = self::PDF;
    }

    public function testFilesOfTheTournamentsDayAreFoundByDateNotByName(): void
    {
        $this->publishNovember();
        $both = DB::$events->add('Damen- und Herrentag', '2099-11-05', 20);
        $startOnly = DB::$events->add('Gemischtes Turnier', '2099-11-07', 20);
        $nothing = DB::$events->add('Damen- und Herrentag', '2099-11-19', 20);
        $this->apiLoginAs('jane', 'Pass123!');

        $this->assertSame(['startlist' => true, 'results' => true], $this->json('GET', "/api/events/$both/club-files")->json());
        $this->assertSame(['startlist' => true, 'results' => false], $this->json('GET', "/api/events/$startOnly/club-files")->json());
        $this->assertSame(['startlist' => false, 'results' => false], $this->json('GET', "/api/events/$nothing/club-files")->json());
        // one month table for all three, cached
        $this->assertSame([self::monthUrl(11, 2099)], $this->fetched);
    }

    public function testThePdfIsPassedThroughInlineSoTheInstalledAppCanShowIt(): void
    {
        $this->publishNovember();
        $id = DB::$events->add('Damen- und Herrentag', '2099-11-05', 20);
        $this->apiLoginAs('jane', 'Pass123!');

        $response = $this->json('GET', "/api/events/$id/club-files/startlist");

        $this->assertSame(200, $response->statusCode);
        $this->assertSame(self::PDF, $response->body);
        $this->assertSame('application/pdf', $response->headers['Content-Type']);
        $this->assertSame('inline; filename="startliste-2099-11-05.pdf"', $response->headers['Content-Disposition']);
    }

    public function testThePdfNeedsNoLoginBecauseTheInAppBrowserHasNoAppCookie(): void
    {
        $this->publishNovember();
        $id = DB::$events->add('Damen- und Herrentag', '2099-11-05', 20);

        $response = $this->json('GET', "/api/events/$id/club-files/startlist");

        $this->assertSame(200, $response->statusCode);
        $this->assertSame(self::PDF, $response->body);
    }

    public function testWhenTheClubDoesNotDeliverAPdfTheMemberLandsOnTheClubCalendar(): void
    {
        $this->publishNovember();
        // results link exists but the club answers with an error page; the 07.11 has no results at all
        $this->web['https://club.example/de/file/2/download?token=b'] = '<html>Access denied</html>';
        $played = DB::$events->add('Damen- und Herrentag', '2099-11-05', 20);
        $noResults = DB::$events->add('Gemischtes Turnier', '2099-11-07', 20);
        $this->apiLoginAs('jane', 'Pass123!');

        foreach (["/api/events/$played/club-files/results", "/api/events/$noResults/club-files/results"] as $uri) {
            $response = $this->json('GET', $uri);
            $this->assertSame(302, $response->statusCode, $uri);
            $this->assertSame(Flavor::resultsUrl(), $response->headers['Location'], $uri);
        }
    }

    public function testLinksToOtherHostsAreIgnored(): void
    {
        $this->publishNovember();
        $id = DB::$events->add('Damen- und Herrentag', '2099-11-12', 20);
        $this->apiLoginAs('jane', 'Pass123!');

        $this->assertSame(['startlist' => false, 'results' => false], $this->json('GET', "/api/events/$id/club-files")->json());
        $this->json('GET', "/api/events/$id/club-files/startlist");
        $this->assertNotContains('https://evil.example/x.pdf', $this->fetched);
    }

    public function testTheMonthIsCachedForHalfAnHourAndKeptWhenTheClubSiteIsDown(): void
    {
        $this->publishNovember();
        $id = DB::$events->add('Damen- und Herrentag', '2099-11-05', 20);
        $this->apiLoginAs('jane', 'Pass123!');
        $this->json('GET', "/api/events/$id/club-files");

        $this->now += 1799;
        $this->json('GET', "/api/events/$id/club-files");
        $this->assertCount(1, $this->fetched);

        // after 30 minutes it asks again; the site is down: the last table stays, the next try waits 5 minutes
        $this->now += 2;
        $this->web = [];
        $this->assertSame(['startlist' => true, 'results' => true], $this->json('GET', "/api/events/$id/club-files")->json());
        $this->assertCount(2, $this->fetched);
        $this->now += 299;
        $this->json('GET', "/api/events/$id/club-files");
        $this->assertCount(2, $this->fetched);
        $this->now += 2;
        $this->json('GET', "/api/events/$id/club-files");
        $this->assertCount(3, $this->fetched);
    }

    public function testClubSiteDownWithoutAnyCacheMeansNoFiles(): void
    {
        $id = DB::$events->add('Damen- und Herrentag', '2099-11-05', 20);
        $this->apiLoginAs('jane', 'Pass123!');

        $this->assertSame(['startlist' => false, 'results' => false], $this->json('GET', "/api/events/$id/club-files")->json());
    }

    public function testFlavourWithoutClubTableHasNoSuchRoutes(): void
    {
        Flavor::override(['resultsTable' => null]);
        $this->publishNovember();
        $id = DB::$events->add('Damen- und Herrentag', '2099-11-05', 20);
        $this->apiLoginAs('jane', 'Pass123!');

        $this->assertSame(404, $this->json('GET', "/api/events/$id/club-files")->statusCode);
        $this->assertSame(404, $this->json('GET', "/api/events/$id/club-files/startlist")->statusCode);
        $this->assertSame([], $this->fetched);
    }

    public function testGuestsSeeThemTooUnknownTournamentOrKindIs404(): void
    {
        $this->publishNovember();
        $id = DB::$events->add('Damen- und Herrentag', '2099-11-05', 20);

        // guests (no account) see them too, like on the club's own calendar
        $this->assertSame(['startlist' => true, 'results' => true], $this->json('GET', "/api/events/$id/club-files")->json());

        $this->apiLoginAs('jane', 'Pass123!');
        $this->assertSame(404, $this->json('GET', '/api/events/999999/club-files')->statusCode);
        $this->assertSame(404, $this->json('GET', "/api/events/$id/club-files/scorecard")->statusCode);
    }

    public function testFlavorJsonValidatesTheUrls(): void
    {
        $file = $this->cacheDir . '-flavor.json';
        $base = json_decode((string) file_get_contents(dirname(__DIR__, 3) . '/frontend/flavors/elfaro/flavor.json'), true);
        try {
            file_put_contents($file, json_encode(['resultsTable' => 'http://insecure.example/'] + $base));
            $this->expectExceptionMessage('resultsTable');
            Flavor::parse($file);
        } finally {
            @unlink($file);
        }
    }

    public function testElFaroAndAmigosConfiguration(): void
    {
        Flavor::reset();
        $root = dirname(__DIR__, 3) . '/frontend/flavors';
        $this->assertStringStartsWith('https://www.golfelfaro.es/', Flavor::parse("$root/elfaro/flavor.json")['resultsTable']);
        $this->assertNull(Flavor::parse("$root/amigos/flavor.json")['resultsTable']);
    }
}
