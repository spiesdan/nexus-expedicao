<?php

namespace Tests\Unit\Support;

use App\Support\UploadPolicy;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Tests\TestCase;

/**
 * C-04 (F-Z6b): disco privado, allowlist de disco/MIME, limite de tamanho,
 * reencode de imagem sem EXIF/GPS e expurgo por retenção.
 */
class UploadPolicyTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config([
            'filesystems.default' => 'local',
            'expedicao.uploads.disk_allowlist' => ['local', 's3'],
            'expedicao.uploads.mime_allowlist' => ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
            'expedicao.uploads.max_bytes' => 8 * 1024 * 1024,
            'expedicao.uploads.max_pixels' => 40_000_000,
            'expedicao.uploads.retention_days' => 30,
            'expedicao.uploads.directory' => 'expedicao-uploads',
        ]);
    }

    private function fixtureBytes(): string
    {
        return (string) file_get_contents(dirname(__DIR__, 2).'/Fixtures/exif-gps.jpg');
    }

    public function test_fixture_really_carries_exif_and_gps_metadata(): void
    {
        $bytes = $this->fixtureBytes();

        $this->assertStringContainsString("Exif\x00\x00", $bytes);
        if (function_exists('exif_read_data')) {
            $tmp = tempnam(sys_get_temp_dir(), 'exif');
            file_put_contents($tmp, $bytes);
            $exif = @exif_read_data($tmp, 'ANY_TAG', true);
            @unlink($tmp);
            $this->assertIsArray($exif);
            $this->assertArrayHasKey('GPS', $exif);
            $this->assertNotEmpty($exif['GPS']);
        }
    }

    public function test_strip_metadata_reencodes_image_without_exif_or_gps(): void
    {
        $bytes = $this->fixtureBytes();
        $clean = UploadPolicy::stripMetadata($bytes, 'image/jpeg');

        $this->assertNotSame($bytes, $clean);
        $this->assertStringNotContainsString("Exif\x00\x00", $clean);
        $this->assertStringNotContainsString('SyntheticCam', $clean);

        $info = getimagesizefromstring($clean);
        $this->assertIsArray($info);
        $this->assertSame(64, $info[0]);
        $this->assertSame(48, $info[1]);

        if (function_exists('exif_read_data')) {
            $tmp = tempnam(sys_get_temp_dir(), 'clean');
            file_put_contents($tmp, $clean);
            $exif = @exif_read_data($tmp, 'ANY_TAG', true);
            @unlink($tmp);
            $this->assertTrue($exif === false || empty($exif['GPS']), 'EXIF/GPS deveria ter sido removido no reencode');
        }
    }

    public function test_store_bytes_writes_sanitized_file_to_private_disk_with_hash(): void
    {
        Storage::fake('local');

        $result = UploadPolicy::storeBytes($this->fixtureBytes(), 'comprovante.jpg', 'local');

        $this->assertSame('local', $result['disk']);
        $this->assertStringStartsWith('expedicao-uploads/', $result['path']);
        $this->assertStringEndsWith('.jpg', $result['path']);
        $this->assertSame('image/jpeg', $result['mime']);
        $this->assertTrue($result['metadata_stripped']);
        $stored = Storage::disk('local')->get($result['path']);
        $this->assertNotNull($stored);
        $this->assertSame($result['sha256'], hash('sha256', $stored));
        $this->assertSame(strlen($stored), $result['bytes']);
        $this->assertStringNotContainsString("Exif\x00\x00", $stored);
    }

    public function test_public_and_unknown_disks_are_rejected(): void
    {
        Storage::fake('local');
        $this->assertSame('local', UploadPolicy::assertDisk(null));
        $this->assertSame('local', UploadPolicy::assertDisk('local'));
        $this->assertSame('s3', UploadPolicy::assertDisk('s3'));

        foreach (['public', 'ftp', 'gcs', 'azure'] as $disk) {
            try {
                UploadPolicy::assertDisk($disk);
                $this->fail("disco {$disk} deveria ser recusado");
            } catch (RuntimeException $e) {
                $this->assertStringContainsString('allowlist privada', $e->getMessage());
            }
        }

        $this->expectException(RuntimeException::class);
        UploadPolicy::storeBytes($this->fixtureBytes(), 'foto.jpg', 'public');
    }

    public function test_svg_html_binary_and_extension_mismatch_are_rejected(): void
    {
        $svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
        $cases = [
            [$svg, 'icone.svg'],
            ['<html><body>oi</body></html>', 'pagina.html'],
            ['<html><body>oi</body></html>', 'falsa.jpg'],
            [$this->fixtureBytes(), 'shell.php'],
            ["\x7fELF\x02\x01\x01\x00binario", 'binario.bin'],
            ['%PDF-1.4 teste', 'nao-e-imagem.jpg'],
        ];

        foreach ($cases as [$bytes, $name]) {
            try {
                UploadPolicy::storeBytes($bytes, $name, 'local');
                $this->fail("upload {$name} deveria ser recusado");
            } catch (RuntimeException $e) {
                $this->assertStringContainsString('Upload recusado', $e->getMessage());
            }
        }
    }

    public function test_empty_and_oversized_files_are_rejected(): void
    {
        Storage::fake('local');
        config(['expedicao.uploads.max_bytes' => 100]);

        try {
            UploadPolicy::storeBytes('', 'vazio.jpg', 'local');
            $this->fail('arquivo vazio deveria ser recusado');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('vazio', $e->getMessage());
        }

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('acima do limite');
        UploadPolicy::storeBytes($this->fixtureBytes(), 'grande.jpg', 'local');
    }

    public function test_pdf_is_allowed_and_kept_private(): void
    {
        Storage::fake('local');

        $result = UploadPolicy::storeBytes("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n", 'documento.pdf', 'local');

        $this->assertSame('application/pdf', $result['mime']);
        $this->assertFalse($result['metadata_stripped']);
        $this->assertStringEndsWith('.pdf', $result['path']);
        $this->assertTrue(Storage::disk('local')->exists($result['path']));
    }

    public function test_download_headers_force_attachment_and_nosniff(): void
    {
        $headers = UploadPolicy::downloadHeaders('prova "final".jpg', 'image/jpeg');

        $this->assertSame('image/jpeg', $headers['Content-Type']);
        $this->assertStringStartsWith('attachment; filename="', $headers['Content-Disposition']);
        $this->assertSame('nosniff', $headers['X-Content-Type-Options']);
        $this->assertSame('private, no-store', $headers['Cache-Control']);
    }

    public function test_purge_expired_removes_only_files_older_than_retention(): void
    {
        Storage::fake('local');
        $disk = Storage::disk('local');
        $disk->put('expedicao-uploads/2026/01/velho.jpg', 'old');
        $disk->put('expedicao-uploads/2026/12/novo.jpg', 'new');
        $disk->put('fora-do-diretorio/velho.jpg', 'fora');
        touch($disk->path('expedicao-uploads/2026/01/velho.jpg'), time() - (40 * 86400));
        touch($disk->path('fora-do-diretorio/velho.jpg'), time() - (40 * 86400));

        $removed = UploadPolicy::purgeExpired('local', 30);

        $this->assertSame(['expedicao-uploads/2026/01/velho.jpg'], $removed);
        $this->assertFalse($disk->exists('expedicao-uploads/2026/01/velho.jpg'));
        $this->assertTrue($disk->exists('expedicao-uploads/2026/12/novo.jpg'));
        $this->assertTrue($disk->exists('fora-do-diretorio/velho.jpg'));
    }
}
