<?php

declare(strict_types=1);

namespace TP\Tests\Integration\Api;

use TP\Core\Flavor;
use TP\Models\DB;
use TP\Tests\Integration\IntegrationTestCase;

/** Admin "Benutzer" list: CSV of all users with the flavour's personal columns – no id, roles or password. */
class UserExportApiTest extends IntegrationTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanDatabase();
    }

    protected function tearDown(): void
    {
        Flavor::reset();
        parent::tearDown();
    }

    /** @return list<list<string>> */
    private function csv(string $body): array
    {
        $body = preg_replace('/^\xEF\xBB\xBF/', '', $body);
        return array_map(fn(string $line) => str_getcsv($line, ',', '"', ''), explode("\r\n", $body));
    }

    public function testElFaroColumnsAndOneRowPerUser(): void
    {
        $id = DB::$users->create('jane', 'Pass123!', male: false, rfeg: 'R-17', memberNumber: '989', firstName: 'Jane', lastName: 'Doe');
        DB::$users->setCommentReader($id, true);
        $this->apiLoginAs('admin', 'Admin123!');

        $response = $this->json('GET', '/api/users/export');

        $this->assertSame(200, $response->statusCode);
        $this->assertStringStartsWith('text/csv', $response->headers['Content-Type']);
        $this->assertMatchesRegularExpression('/filename="benutzer_\d{4}-\d{2}-\d{2}\.csv"/', $response->headers['Content-Disposition']);
        $this->assertStringStartsWith("\xEF\xBB\xBF", $response->body);
        $rows = $this->csv($response->body);
        $this->assertSame(['Benutzername', 'Vorname', 'Nachname', 'Anrede', 'Mitgliedernummer', 'RFeg'], $rows[0]);
        $this->assertContains(['jane', 'Jane', 'Doe', 'Frau', '989', 'R-17'], $rows);
        // admin + jane, no role, id or password column
        $this->assertCount(3, $rows);
        $this->assertStringNotContainsString('Pass123', $response->body);
        $this->assertStringNotContainsString('argon2', $response->body);
    }

    public function testAmigosColumnsFollowTheFlavour(): void
    {
        Flavor::override(['genderSplit' => false, 'userFields' => ['phone', 'handicap', 'priority']]);
        $id = DB::$users->create('max', 'Pass123!', firstName: 'Max', lastName: 'Muster');
        DB::$users->updateExtra($id, ['phone' => '+34 600', 'handicap' => 12.4, 'priority' => 3]);
        $this->apiLoginAs('admin', 'Admin123!');

        $rows = $this->csv($this->json('GET', '/api/users/export')->body);

        $this->assertSame(['Benutzername', 'Vorname', 'Nachname', 'Telefon', 'Handicap', 'Prio'], $rows[0]);
        // a leading + would make a spreadsheet run "+34 600" as a formula: it gets the ' guard like every such cell
        $this->assertContains(['max', 'Max', 'Muster', "'+34 600", '12.4', '3'], $rows);
    }

    public function testCellsThatLookLikeFormulasAreDefused(): void
    {
        DB::$users->create('evil', 'Pass123!', firstName: '=HYPERLINK("x")', lastName: 'Doe');
        $this->apiLoginAs('admin', 'Admin123!');

        $body = $this->json('GET', '/api/users/export')->body;

        $this->assertStringContainsString('"\'=HYPERLINK(""x"")"', $body);
    }

    public function testOnlyAdmins(): void
    {
        DB::$users->create('jane', 'Pass123!');
        $this->apiLoginAs('jane', 'Pass123!');

        $this->assertSame(403, $this->json('GET', '/api/users/export')->statusCode);
    }
}
