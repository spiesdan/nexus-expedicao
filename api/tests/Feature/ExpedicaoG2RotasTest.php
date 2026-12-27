<?php

namespace Tests\Feature;

use App\Support\Expedicao\G2\QueryConfigGuard;
use Fleetbase\Http\Middleware\EnsureFleetbaseConfigured;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * Rotas G2 públicas /v1 da zona (P4/P7 144/144): 10 rotas do contrato que
 * faltavam + 3 chaves requisitoRota (proofs/positions/documents).
 *
 * Testes sem banco: registro das rotas/middlewares, fail-closed sem credencial
 * (401), OAuth/api-or-platform fechados (404 sem token) e guarda pura de
 * query_config contra company de outro tenant.
 */
class ExpedicaoG2RotasTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->marcarFleetbaseConfiguradoNosTestes();
    }

    /**
     * O middleware global da core-api devolve 503 em /v1/* sem banco; nos
     * testes de rota marcamos a flag estática como em instalação configurada.
     */
    private function marcarFleetbaseConfiguradoNosTestes(): void
    {
        if (!class_exists(EnsureFleetbaseConfigured::class)) {
            return;
        }
        $propriedade = new \ReflectionProperty(EnsureFleetbaseConfigured::class, 'configured');
        $propriedade->setAccessible(true);
        $propriedade->setValue(null, true);
    }

    /**
     * @return array<string, array{0: string, 1: string}>
     */
    public static function rotasProtegidas(): array
    {
        return [
            'PATCH order'            => ['PATCH', '/v1/orders/abc'],
            'POST orders bulk'       => ['POST', '/v1/orders/bulk'],
            'POST orders import'     => ['POST', '/v1/orders/import'],
            'POST orders export'     => ['POST', '/v1/orders/export'],
            'POST order for-assign'  => ['POST', '/v1/orders/abc/for-assign'],
            'POST order clone'       => ['POST', '/v1/orders/abc/clone'],
            'GET report'             => ['GET', '/v1/reports/abc'],
            'POST reports export'    => ['POST', '/v1/reports/export'],
            'GET proof'              => ['GET', '/v1/proofs/abc'],
            'GET position'           => ['GET', '/v1/positions/abc'],
            'GET document'           => ['GET', '/v1/documents/abc'],
        ];
    }

    public function test_rotas_g2_estao_registradas_no_v1_publico_com_fleetbase_api(): void
    {
        $rotas = [];
        foreach (Route::getRoutes() as $rota) {
            $uri = '/' . ltrim($rota->uri(), '/');
            foreach ($rota->methods() as $metodo) {
                if (in_array($metodo, ['HEAD', 'OPTIONS'], true)) {
                    continue;
                }
                $rotas[$metodo . ' ' . $uri] = $rota;
            }
        }

        $esperadas = [
            'PATCH /v1/orders/{id}',
            'POST /v1/orders/bulk',
            'POST /v1/orders/import',
            'POST /v1/orders/export',
            'POST /v1/orders/{id}/for-assign',
            'POST /v1/orders/{id}/clone',
            'GET /v1/reports/{id}',
            'POST /v1/reports/export',
            'GET /v1/proofs/{id}',
            'GET /v1/positions/{id}',
            'GET /v1/documents/{id}',
        ];

        foreach ($esperadas as $chave) {
            $this->assertArrayHasKey($chave, $rotas, "rota G2 ausente: {$chave}");
            $middlewares = $rotas[$chave]->gatherMiddleware();
            $this->assertContains('fleetbase.api', $middlewares, "rota sem fleetbase.api: {$chave}");
        }

        $this->assertArrayHasKey('POST /v1/oauth/token', $rotas);

        $plataforma = null;
        foreach (Route::getRoutes() as $rota) {
            if ('/' . ltrim($rota->uri(), '/') === '/api-or-platform/{any?}') {
                $plataforma = $rota;
                break;
            }
        }
        $this->assertNotNull($plataforma, 'rota ALL /api-or-platform/* ausente');
        $this->assertContains('GET', $plataforma->methods());
        $this->assertContains('POST', $plataforma->methods());
        $this->assertContains('DELETE', $plataforma->methods());
        $this->assertNotContains('fleetbase.api', $plataforma->gatherMiddleware());
    }

    /**
     * @dataProvider rotasProtegidas
     */
    public function test_rotas_g2_sem_credencial_respondem_401(string $metodo, string $caminho): void
    {
        $resposta = $this->call(
            $metodo,
            $caminho,
            [],
            [],
            [],
            ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
            $metodo === 'GET' ? null : '{}'
        );

        $resposta->assertStatus(401);
    }

    public function test_oauth_token_v1_falha_fechado_sem_emitir_token(): void
    {
        $resposta = $this->call(
            'POST',
            '/v1/oauth/token',
            [],
            [],
            [],
            ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
            json_encode(['grant_type' => 'client_credentials'])
        );

        $resposta->assertStatus(404);
        $corpo = (string) $resposta->getContent();
        foreach (['access_token', 'refresh_token', 'token_type', 'id_token', 'client_secret'] as $proibido) {
            $this->assertStringNotContainsString($proibido, $corpo);
        }
        $this->assertStringContainsString('no-store', (string) $resposta->headers->get('Cache-Control'));
    }

    public function test_api_or_platform_falha_fechado_em_qualquer_metodo_e_subcaminho(): void
    {
        foreach ([
            ['GET', '/api-or-platform/health'],
            ['POST', '/api-or-platform/tokens'],
            ['GET', '/api-or-platform'],
            ['PUT', '/api-or-platform/qualquer/coisa'],
        ] as [$metodo, $caminho]) {
            $resposta = $this->call(
                $metodo,
                $caminho,
                [],
                [],
                [],
                ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
                $metodo === 'GET' ? null : '{}'
            );

            $resposta->assertStatus(404);
            $corpo = (string) $resposta->getContent();
            $this->assertStringNotContainsString('platform_token', $corpo);
            $this->assertStringNotContainsString('access_token', $corpo);
            $this->assertStringContainsString('no-store', (string) $resposta->headers->get('Cache-Control'));
        }
    }

    public function test_guarda_de_query_config_reconhece_outra_company(): void
    {
        $a = '0a000000-0000-4000-8000-000000000001';
        $b = '0b000000-0000-4000-8000-000000000002';

        $this->assertTrue(QueryConfigGuard::mencionaOutraEmpresa(
            ['table' => ['name' => 'orders'], 'company_uuid' => $b],
            $a
        ));
        $this->assertTrue(QueryConfigGuard::mencionaOutraEmpresa(
            [
                'table'      => ['name' => 'orders'],
                'columns'    => [['name' => 'uuid']],
                'conditions' => [['field' => 'company_uuid', 'operator' => '=', 'value' => $b]],
            ],
            $a
        ));
        $this->assertTrue(QueryConfigGuard::mencionaOutraEmpresa(
            ['table' => ['name' => 'orders'], 'conditions' => [['column' => 'organization_id', 'values' => [$a, $b]]]],
            $a
        ));

        $this->assertFalse(QueryConfigGuard::mencionaOutraEmpresa(
            ['table' => ['name' => 'orders'], 'company_uuid' => $a],
            $a
        ));
        $this->assertFalse(QueryConfigGuard::mencionaOutraEmpresa(
            [
                'table'      => ['name' => 'orders'],
                'columns'    => [['name' => 'uuid']],
                'conditions' => [['field' => 'company_uuid', 'operator' => '=', 'value' => $a]],
            ],
            $a
        ));
        $this->assertFalse(QueryConfigGuard::mencionaOutraEmpresa(
            ['table' => ['name' => 'orders'], 'columns' => [['name' => 'internal_id']]],
            $a
        ));
    }
}
