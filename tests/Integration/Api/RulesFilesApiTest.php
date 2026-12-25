<?php

declare(strict_types=1);

namespace TP\Tests\Integration\Api;

use TP\Models\DB;
use TP\Services\RulesFiles;
use TP\Tests\Integration\IntegrationTestCase;

/** Rules PDF per tournament: admins upload, replace and remove it; everyone (guests too) opens it inline. */
class RulesFilesApiTest extends IntegrationTestCase
{
    private string $dir;
    /** @var list<string> */
    private array $temp = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanDatabase();
        $this->dir = sys_get_temp_dir() . '/tp-rules-' . bin2hex(random_bytes(6));
        $_ENV['RULES_DIR'] = $this->dir;
    }

    protected function tearDown(): void
    {
        $_FILES = [];
        foreach ([...glob($this->dir . '/*') ?: [], ...$this->temp] as $file) {
            @unlink($file);
        }
        @rmdir($this->dir);
        unset($_ENV['RULES_DIR']);
        parent::tearDown();
    }

    private function upload(int $eventId, string $content, int $error = UPLOAD_ERR_OK): \TP\Tests\Integration\TestResponse
    {
        $tmp = tempnam(sys_get_temp_dir(), 'tp-upload');
        file_put_contents($tmp, $content);
        $this->temp[] = $tmp;
        $_FILES = ['file' => ['name' => 'regeln.pdf', 'type' => 'application/pdf', 'tmp_name' => $tmp, 'error' => $error, 'size' => strlen($content)]];
        try {
            return $this->json('POST', "/api/events/{$eventId}/rules");
        } finally {
            $_FILES = [];
        }
    }

    public function testAdminUploadsEveryoneOpensItInline(): void
    {
        $id = DB::$events->add('Spassturnier', '2099-06-04', 40);
        $this->apiLoginAs('admin', 'Admin123!');

        $uploaded = $this->upload($id, "%PDF-1.4\n6 Löcher Bestball");
        $this->assertSame(200, $uploaded->statusCode);
        $this->assertTrue($uploaded->json()['event']['hasRules']);

        $_SESSION = [];
        // guests (no login) see that there are rules and open them
        $this->assertTrue($this->json('GET', "/api/events/{$id}/guest-info")->json()['hasRules']);
        $pdf = $this->json('GET', "/api/events/{$id}/rules");
        $this->assertSame(200, $pdf->statusCode);
        $this->assertSame("%PDF-1.4\n6 Löcher Bestball", $pdf->body);
        $this->assertSame('application/pdf', $pdf->headers['Content-Type']);
        $this->assertSame('inline; filename="spielregeln-2099-06-04.pdf"', $pdf->headers['Content-Disposition']);
    }

    public function testReplaceAndRemove(): void
    {
        $id = DB::$events->add('Spassturnier', '2099-06-04', 40);
        $this->apiLoginAs('admin', 'Admin123!');
        $this->upload($id, '%PDF-1 old');

        $this->upload($id, '%PDF-1 new');
        $this->assertSame('%PDF-1 new', $this->json('GET', "/api/events/{$id}/rules")->body);

        $removed = $this->json('DELETE', "/api/events/{$id}/rules");
        $this->assertFalse($removed->json()['event']['hasRules']);
        $this->assertSame(404, $this->json('GET', "/api/events/{$id}/rules")->statusCode);
    }

    public function testOnlyPdfsAndCleanUploads(): void
    {
        $id = DB::$events->add('Spassturnier', '2099-06-04', 40);
        $this->apiLoginAs('admin', 'Admin123!');

        $word = $this->upload($id, 'PK word document');
        $this->assertSame(422, $word->statusCode);
        $this->assertSame('events.rules_not_pdf', $word->json()['fields']['file']['key']);

        // too large for PHP (the upload never arrived) or no file at all: the limit is named
        $tooLarge = $this->upload($id, '', UPLOAD_ERR_INI_SIZE);
        $this->assertSame('events.rules_upload_failed', $tooLarge->json()['fields']['file']['key']);
        $this->assertSame(RulesFiles::maxMb(), $tooLarge->json()['fields']['file']['params']['max']);
        $none = $this->json('POST', "/api/events/{$id}/rules");
        $this->assertSame('events.rules_upload_failed', $none->json()['fields']['file']['key']);

        $this->assertFalse(RulesFiles::exists($id));
    }

    public function testOnlyAdminsUploadOrRemove(): void
    {
        $id = DB::$events->add('Spassturnier', '2099-06-04', 40);
        DB::$users->create('jane', 'Pass123!');
        $this->apiLoginAs('jane', 'Pass123!');

        $this->assertSame(403, $this->upload($id, '%PDF-1 x')->statusCode);
        $this->assertSame(403, $this->json('DELETE', "/api/events/{$id}/rules")->statusCode);
        $this->assertFalse(RulesFiles::exists($id));
    }

    public function testUnknownTournamentAndDeletingTheTournamentRemovesTheFile(): void
    {
        $id = DB::$events->add('Spassturnier', '2099-06-04', 40);
        $this->apiLoginAs('admin', 'Admin123!');
        $this->assertSame(404, $this->upload(999999, '%PDF-1 x')->statusCode);
        $this->assertSame(404, $this->json('GET', '/api/events/999999/rules')->statusCode);

        $this->upload($id, '%PDF-1 x');
        $this->json('DELETE', "/api/events/{$id}");
        $this->assertFalse(RulesFiles::exists($id));
    }
}
