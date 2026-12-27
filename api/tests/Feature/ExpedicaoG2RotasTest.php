<?php

namespace Tests\Feature;

use App\Http\Controllers\Expedicao\G2\ReportsG2Controller;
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
    private const EMPRESA_A = '0a000000-0000-4000-8000-000000000001';
    private const EMPRESA_B = '0b000000-0000-4000-8000-000000000002';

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
        $a = self::EMPRESA_A;
        $b = self::EMPRESA_B;

        $this->assertTrue(QueryConfigGuard::mencionaOutraEmpresa(
            ['table' => ['name' => 'orders'], 'company_uuid' => $b],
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
            ['table' => ['name' => 'orders'], 'columns' => [['name' => 'internal_id']]],
            $a
        ));
    }

    public function test_guarda_reconhece_outra_company_na_forma_real_de_condicao(): void
    {
        $a = self::EMPRESA_A;
        $b = self::EMPRESA_B;

        // Forma aceita pelo ReportQueryValidator: field é objeto {name, table}
        // e o valor é irmão (não a forma plana antiga).
        $config = [
            'table'      => ['name' => 'orders'],
            'columns'    => [['name' => 'uuid']],
            'conditions' => [[
                'field'    => ['name' => 'company_uuid', 'table' => 'orders'],
                'operator' => ['value' => '='],
                'value'    => $b,
            ]],
        ];
        $this->assertTrue(QueryConfigGuard::mencionaOutraEmpresa($config, $a));

        $config['conditions'][0]['value'] = $a;
        $this->assertFalse(QueryConfigGuard::mencionaOutraEmpresa($config, $a));

        // Grupo aninhado com logicalOperator/conditions e operador in com lista.
        $aninhado = [
            'table'      => ['name' => 'orders'],
            'conditions' => [[
                'logicalOperator' => 'or',
                'conditions'      => [
                    [
                        'field'    => ['name' => 'uuid', 'table' => 'orders'],
                        'operator' => ['value' => '='],
                        'value'    => 'qualquer',
                    ],
                    [
                        'field'    => ['name' => 'company_uuid', 'table' => 'orders'],
                        'operator' => ['value' => 'in'],
                        'value'    => [$a, $b],
                    ],
                ],
            ]],
        ];
        $this->assertTrue(QueryConfigGuard::mencionaOutraEmpresa($aninhado, $a));

        // Caminho/alias com company_uuid e "in" em string separada por vírgula.
        $this->assertTrue(QueryConfigGuard::mencionaOutraEmpresa([
            'conditions' => [[
                'field'    => ['name' => 'customer.company_uuid'],
                'operator' => ['value' => '='],
                'value'    => $b,
            ]],
        ], $a));
        $this->assertTrue(QueryConfigGuard::mencionaOutraEmpresa([
            'conditions' => [[
                'field'    => ['name' => 'orders.company_uuid'],
                'operator' => ['value' => 'in'],
                'value'    => "{$a},{$b}",
            ]],
        ], $a));
    }

    public function test_guarda_reconhece_outra_company_em_expressao_de_coluna_computada(): void
    {
        $a = self::EMPRESA_A;
        $b = self::EMPRESA_B;

        $config = [
            'table'            => ['name' => 'orders'],
            'computed_columns' => [[
                'name'       => 'vazamento',
                'expression' => "IF(company_uuid = '{$b}', 1, 0)",
            ]],
        ];
        $this->assertTrue(QueryConfigGuard::mencionaOutraEmpresa($config, $a));

        $config['computed_columns'][0]['expression'] = "IF(company_uuid = '{$a}', 1, 0)";
        $this->assertFalse(QueryConfigGuard::mencionaOutraEmpresa($config, $a));

        $config['computed_columns'][0]['expression'] = "IF(orders.company_uuid IN ('{$a}', '{$b}'), 1, 0)";
        $this->assertTrue(QueryConfigGuard::mencionaOutraEmpresa($config, $a));

        // Literal comum sem relação com company não dispara.
        $config['computed_columns'][0]['expression'] = "CASE WHEN amount > 0 THEN 'High' ELSE 'Low' END";
        $this->assertFalse(QueryConfigGuard::mencionaOutraEmpresa($config, $a));
    }

    public function test_guarda_reconhece_joins_manuais_para_recusa_422(): void
    {
        $forjadoSnake = [
            'table'   => ['name' => 'orders'],
            'columns' => [['name' => 'uuid'], ['name' => 'customer.email'], ['name' => 'customer.phone']],
            'joins'   => [[
                'table'       => 'contacts',
                'type'        => 'left',
                'local_key'   => 'type',
                'foreign_key' => 'type',
                'name'        => 'customer',
                'localTable'  => 'orders',
                'localKey'    => 'type',
                'foreignKey'  => 'type',
            ]],
        ];
        $this->assertTrue(QueryConfigGuard::possuiJoins($forjadoSnake));
        $this->assertTrue(QueryConfigGuard::possuiJoins(['joins' => 'forjado']));
        $this->assertFalse(QueryConfigGuard::possuiJoins(['table' => ['name' => 'orders'], 'joins' => []]));
        $this->assertFalse(QueryConfigGuard::possuiJoins(['table' => ['name' => 'orders']]));
    }

    /**
     * SEG-PR3-01: com a API key da company A (sessão company=A), o payload
     * forjado do parecer de Segurança (join manual em contacts por type, com
     * local_key/foreign_key e camelCase) precisa responder 422 antes do
     * validador/conversor, sem executar export nem consultar banco.
     */
    public function test_reports_export_recusa_joins_forjados_com_422_sem_executar_export(): void
    {
        Route::post('/__g2-teste/reports-export', [ReportsG2Controller::class, 'export']);

        $payloads = [
            'snake_case' => [
                'table'   => ['name' => 'orders'],
                'columns' => [['name' => 'uuid'], ['name' => 'customer.email'], ['name' => 'customer.phone']],
                'joins'   => [[
                    'table'       => 'contacts',
                    'type'        => 'left',
                    'local_key'   => 'type',
                    'foreign_key' => 'type',
                    'name'        => 'customer',
                    'localTable'  => 'orders',
                    'localKey'    => 'type',
                    'foreignKey'  => 'type',
                ]],
            ],
            'camel_case' => [
                'table'   => ['name' => 'orders'],
                'columns' => [['name' => 'uuid'], ['name' => 'customer.email']],
                'joins'   => [[
                    'table'      => 'contacts',
                    'type'       => 'left',
                    'localTable' => 'orders',
                    'localKey'   => 'type',
                    'foreignKey' => 'type',
                    'alias'      => 'customer',
                    'name'       => 'customer',
                ]],
            ],
        ];

        foreach ($payloads as $nome => $queryConfig) {
            $resposta = $this->withSession(['company' => self::EMPRESA_A])
                ->postJson('/__g2-teste/reports-export', ['format' => 'csv', 'query_config' => $queryConfig]);

            $resposta->assertStatus(422, "payload {$nome} deveria ser recusado com 422");
            $this->assertSame('Manual joins are not allowed in reports export.', $resposta->json('error'));
            $this->assertArrayNotHasKey('data', (array) $resposta->json());
            $this->assertArrayNotHasKey('success', (array) $resposta->json());
        }
    }

    public function test_reports_export_recusa_outra_company_na_forma_real_com_422(): void
    {
        Route::post('/__g2-teste/reports-export', [ReportsG2Controller::class, 'export']);

        $queryConfig = [
            'table'      => ['name' => 'orders'],
            'columns'    => [['name' => 'uuid']],
            'conditions' => [[
                'field'    => ['name' => 'company_uuid', 'table' => 'orders'],
                'operator' => ['value' => '='],
                'value'    => self::EMPRESA_B,
            ]],
        ];

        $resposta = $this->withSession(['company' => self::EMPRESA_A])
            ->postJson('/__g2-teste/reports-export', ['format' => 'csv', 'query_config' => $queryConfig]);

        $resposta->assertStatus(422);
        $this->assertSame('query_config references another organization.', $resposta->json('error'));
    }
}
