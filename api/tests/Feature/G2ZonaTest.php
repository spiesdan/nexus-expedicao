<?php

namespace Tests\Feature;

use App\Support\G2Config;
use Illuminate\Support\Facades\Artisan;
use RuntimeException;
use Tests\TestCase;

/**
 * G2 P5/P6 (lado zona): fonte viva de contagens e refs G2_* fail-closed.
 * Nenhum valor de segredo/PII pode aparecer em saida ou checklist.
 */
class G2ZonaTest extends TestCase
{
    private ?string $fixtureTemp = null;

    protected function tearDown(): void
    {
        if ($this->fixtureTemp !== null && is_file($this->fixtureTemp)) {
            unlink($this->fixtureTemp);
        }
        $this->fixtureTemp = null;
        config(['expedicao.synthetic_staging' => true]);
        parent::tearDown();
    }

    public function test_contagens_falha_fechado_sem_fixtures_configuradas(): void
    {
        config([
            'expedicao.synthetic_staging' => true,
            'expedicao.g2.fixtures_path' => '',
        ]);

        try {
            G2Config::fixturesPath();
            $this->fail('G2Config::fixturesPath deveria falhar sem G2_CONTAGENS_FIXTURES');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('fail-closed', $e->getMessage());
            $this->assertStringContainsString('G2_CONTAGENS_FIXTURES', $e->getMessage());
        }

        $rc = Artisan::call('expedicao:contagens-g2');
        $this->assertSame(2, $rc);
        $this->assertSame('', trim((string) Artisan::output()));
    }

    public function test_contagens_falha_fechado_em_modo_real_antes_de_ler_banco(): void
    {
        config([
            'expedicao.synthetic_staging' => false,
            'expedicao.g2.fixtures_path' => '/caminho/que/nao/existe.json',
        ]);
        $cmd = $this->app->make(\App\Console\Commands\ExpedicaoContagensG2Command::class);
        $rc = $cmd->handle($this->app->make(\App\Support\G2Contagens::class));
        $this->assertSame(2, $rc);
    }

    public function test_refs_g2_lista_somente_nomes_e_booleanos(): void
    {
        $this->fixtureTemp = tempnam(sys_get_temp_dir(), 'g2fx-');
        file_put_contents($this->fixtureTemp, '{"segredo":"nao_pode_vazar_no_checklist"}');

        config(['expedicao.g2.fixtures_path' => '']);
        $rc = Artisan::call('expedicao:refs-g2');
        $this->assertSame(2, $rc);
        $out = (string) Artisan::output();
        $doc = json_decode($out, true, 512, JSON_THROW_ON_ERROR);
        $this->assertSame('g2-refs-v1', $doc['schema']);
        $this->assertSame('zona AGPL', $doc['escopo']);
        $this->assertFalse($doc['todas_ok']);
        $this->assertCount(1, $doc['refs']);
        $this->assertSame('G2_CONTAGENS_FIXTURES', $doc['refs'][0]['nome']);
        $this->assertFalse($doc['refs'][0]['presente']);
        $this->assertFalse($doc['refs'][0]['valida']);
        $this->assertArrayNotHasKey('valor', $doc['refs'][0]);

        config(['expedicao.g2.fixtures_path' => $this->fixtureTemp]);
        $rc = Artisan::call('expedicao:refs-g2');
        $this->assertSame(0, $rc);
        $out = (string) Artisan::output();
        $this->assertStringNotContainsString('nao_pode_vazar', $out);
        $doc = json_decode($out, true, 512, JSON_THROW_ON_ERROR);
        $this->assertTrue($doc['todas_ok']);
        $this->assertTrue($doc['refs'][0]['presente']);
        $this->assertTrue($doc['refs'][0]['valida']);
        $this->assertFalse($doc['refs'][0]['segredo']);
    }
}
