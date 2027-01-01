<?php

namespace Tests\Feature;

use App\Models\Expedicao\P4208\AuditoriaRastreio;
use Fleetbase\Http\Middleware\EnsureFleetbaseConfigured;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * P4.2-08: rotas de rastreio registradas (console em fleetbase.api; públicas
 * internas fora do grupo), 401 sem credencial nas de console, contrato JSON
 * fail-closed nas internas e auditoria append-only. Sem banco.
 */
class ExpedicaoP4208RotasTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (class_exists(EnsureFleetbaseConfigured::class)) {
            $propriedade = new \ReflectionProperty(EnsureFleetbaseConfigured::class, 'configured');
            $propriedade->setAccessible(true);
            $propriedade->setValue(null, true);
        }
    }

    /** @return array<string, array{0:string,1:string}> */
    public static function rotasConsole(): array
    {
        return [
            'GET live'                  => ['GET', '/v1/expedicao/rastreio/live'],
            'GET posicoes'              => ['GET', '/v1/expedicao/rastreio/live/PED-0001/posicoes'],
            'POST links'                => ['POST', '/v1/expedicao/rastreio/pedidos/PED-0001/links'],
            'GET links'                 => ['GET', '/v1/expedicao/rastreio/links'],
            'DELETE links'              => ['DELETE', '/v1/expedicao/rastreio/links/0a000000-0000-4000-8000-000000000001'],
            'GET auditoria'             => ['GET', '/v1/expedicao/rastreio/auditoria'],
        ];
    }

    public function test_rotas_p4208_registradas(): void
    {
        $rotas = [];
        foreach (Route::getRoutes() as $rota) {
            foreach ($rota->methods() as $metodo) {
                if (in_array($metodo, ['HEAD', 'OPTIONS'], true)) {
                    continue;
                }
                $rotas[$metodo.' /'.ltrim($rota->uri(), '/')] = $rota;
            }
        }
        $console = [
            'GET /v1/expedicao/rastreio/live',
            'GET /v1/expedicao/rastreio/live/{pedido}/posicoes',
            'POST /v1/expedicao/rastreio/pedidos/{pedido}/links',
            'GET /v1/expedicao/rastreio/links',
            'DELETE /v1/expedicao/rastreio/links/{id}',
            'GET /v1/expedicao/rastreio/auditoria',
        ];
        foreach ($console as $chave) {
            $this->assertArrayHasKey($chave, $rotas, "rota P4.2-08 ausente: {$chave}");
            $this->assertContains('fleetbase.api', $rotas[$chave]->gatherMiddleware(), "rota sem fleetbase.api: {$chave}");
        }
        foreach ([
            'POST /int/v1/expedicao/rastreio/publico/consultar',
            'POST /int/v1/expedicao/rastreio/publico/verificar-pin',
        ] as $chave) {
            $this->assertArrayHasKey($chave, $rotas, "rota pública P4.2-08 ausente: {$chave}");
            $this->assertNotContains('fleetbase.api', $rotas[$chave]->gatherMiddleware(), "rota interna não deve usar fleetbase.api: {$chave}");
        }
        // Tracker A-03b existente intacto.
        $this->assertArrayHasKey('GET /v1/expedicao/orders/{id}/tracker', $rotas);
    }

    /**
     * @dataProvider rotasConsole
     */
    public function test_rotas_p4208_console_sem_credencial_respondem_401(string $metodo, string $caminho): void
    {
        $resposta = $this->call($metodo, $caminho, [], [], [], ['HTTP_ACCEPT' => 'application/json']);
        $resposta->assertStatus(401);
        $this->assertStringNotContainsString('stack', strtolower((string) $resposta->getContent()));
    }

    public function test_rotas_publicas_internas_falham_fechado_no_contrato_json(): void
    {
        foreach (['/int/v1/expedicao/rastreio/publico/consultar', '/int/v1/expedicao/rastreio/publico/verificar-pin'] as $uri) {
            $r = $this->call('POST', $uri, [], [], [], ['CONTENT_TYPE' => 'text/plain', 'HTTP_ACCEPT' => 'application/json'], '{}');
            $r->assertStatus(415);
            $this->assertSame('content_type_invalido', $r->json('codigo'));
            $this->assertSame('no-store, private', $r->headers->get('Cache-Control'));
            $this->assertSame('no-referrer', $r->headers->get('Referrer-Policy'));

            $r = $this->call('POST', $uri, [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], '{nao-json');
            $r->assertStatus(400);
            $this->assertSame('json_invalido', $r->json('codigo'));

            $r = $this->call('POST', $uri, [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], '[]');
            $r->assertStatus(422);
            $this->assertSame('payload_invalido', $r->json('codigo'));

            $r = $this->call('POST', $uri, [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], '{"campo_extra":1}');
            $r->assertStatus(422);
            $this->assertArrayHasKey('erros', (array) $r->json());

            $grande = json_encode(['numero' => 'PED-1', 'token' => str_repeat('a', 6000)]);
            $r = $this->call('POST', $uri, [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], (string) $grande);
            $r->assertStatus(413);
            $this->assertSame('payload_muito_grande', $r->json('codigo'));
        }
    }

    public function test_auditoria_p4208_e_append_only(): void
    {
        $aud = new AuditoriaRastreio();
        $aud->exists = true;
        $aud->uuid = '00000000-0000-4000-8000-000000000000';
        $aud->company_uuid = '0a000000-0000-4000-8000-000000000001';
        $aud->acao = 'link.criado';
        $aud->recurso = 'link';
        try {
            $aud->save();
            $this->fail('update de auditoria deveria lançar LogicException');
        } catch (\LogicException $e) {
            $this->assertStringContainsString('append-only', $e->getMessage());
        }
        try {
            $aud->delete();
            $this->fail('delete de auditoria deveria lançar LogicException');
        } catch (\LogicException $e) {
            $this->assertStringContainsString('append-only', $e->getMessage());
        }
    }
}
