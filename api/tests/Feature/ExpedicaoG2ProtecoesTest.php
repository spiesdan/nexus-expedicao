<?php

namespace Tests\Feature;

use App\Http\Controllers\Expedicao\G2\OrdersG2Controller;
use App\Support\Expedicao\G2\AtualizacaoDePedidoProibida;
use Fleetbase\Http\Middleware\EnsureFleetbaseConfigured;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * Correções G2 rodada v1.16.1 na zona (sem banco):
 * - ADV-GATE-09: PATCH/PUT /v1/orders/{id} com force/skip_gate/pular_gate/
 *   status/version/versao → 422 uniforme antes de qualquer escrita/gate;
 * - ADV-WH-07: /v1/webhook-endpoints(/...) públicos → 403 fail-closed (POST/GET);
 * - A1: GET /v1/orders/{id} registrado com fleetbase.api e controller próprio
 *   (resolve uuid/public_id/internal_id escopado à company).
 */
class ExpedicaoG2ProtecoesTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (class_exists(EnsureFleetbaseConfigured::class)) {
            $p = new \ReflectionProperty(EnsureFleetbaseConfigured::class, 'configured');
            $p->setAccessible(true);
            $p->setValue(null, true);
        }
    }

    public function test_atualizacao_proibida_lista_campos_sem_case(): void
    {
        $campos = AtualizacaoDePedidoProibida::presentes([
            'FORCE' => true,
            'skip_gate' => true,
            'Pular_Gate' => true,
            'status' => 'publicado',
            'version' => 999,
            'versao' => 999,
            'notes' => 'ok',
            'internal_id' => 'SYNTH-PED-A-0001',
        ]);
        $this->assertSame(
            ['force', 'pular_gate', 'skip_gate', 'status', 'versao', 'version'],
            $campos
        );
        $this->assertSame([], AtualizacaoDePedidoProibida::presentes(['notes' => 'oi', 'internal_id' => 'X']));
    }

    /**
     * @dataProvider corposProibidos
     */
    public function test_patch_e_put_orders_com_campos_de_gate_respondem_422_sem_escrita(string $metodo, array $corpo): void
    {
        $resposta = $this->call(
            $metodo,
            '/v1/orders/0a000000-0000-4000-8000-0000000000a1',
            [],
            [],
            [],
            ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
            json_encode($corpo)
        );
        $resposta->assertStatus(422);
        $resposta->assertHeader('Cache-Control', 'no-store, private');
        $json = $resposta->json();
        $this->assertArrayHasKey('campos_proibidos', $json);
        foreach (array_keys($corpo) as $k) {
            $this->assertContains(strtolower($k), $json['campos_proibidos']);
        }
    }

    public static function corposProibidos(): array
    {
        return [
            'patch ADV-GATE-09' => ['PATCH', [
                'force' => true,
                'skip_gate' => true,
                'pular_gate' => true,
                'status' => 'publicado',
                'version' => 999,
                'versao' => 999,
            ]],
            'put status/version' => ['PUT', ['status' => 'publicado', 'version' => 10]],
            'patch dispatch booleano' => ['PATCH', ['dispatch' => true]],
            'patch pular_google_check' => ['PATCH', ['pular_google_check' => true]],
        ];
    }

    public function test_patch_com_corpo_legitimo_nao_e_barrado_pelo_middleware(): void
    {
        // Sem credencial chega ao fleetbase.api → 401 (não 422 do bloqueio).
        $resposta = $this->call(
            'PATCH',
            '/v1/orders/abc',
            [],
            [],
            [],
            ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
            json_encode(['notes' => 'nota sintetica', 'internal_id' => 'SYNTH-PED-A-0001'])
        );
        $resposta->assertStatus(401);
    }

    /**
     * @dataProvider rotasWebhookPublicas
     */
    public function test_webhook_endpoints_publicos_fechados_para_api_key(string $metodo, string $caminho): void
    {
        $resposta = $this->call(
            $metodo,
            $caminho,
            [],
            [],
            [],
            ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
            $metodo === 'GET' ? null : json_encode([
                'id' => 'w0000000-0000-4000-8000-0000000000b1',
                'url' => 'https://exfil.example.invalid/hook',
                'events' => ['order.updated'],
            ])
        );
        $resposta->assertStatus(403);
        $resposta->assertHeader('Cache-Control', 'no-store, private');
        $this->assertSame(['error' => 'Forbidden.'], $resposta->json());
    }

    public static function rotasWebhookPublicas(): array
    {
        return [
            'POST /v1/webhook-endpoints' => ['POST', '/v1/webhook-endpoints'],
            'GET /v1/webhook-endpoints' => ['GET', '/v1/webhook-endpoints'],
            'GET /v1/webhook-endpoints/{id}' => ['GET', '/v1/webhook-endpoints/w0000000-0000-4000-8000-0000000000b1'],
            'POST rotate-secret' => ['POST', '/v1/webhook-endpoints/w0000000-0000-4000-8000-0000000000b1/rotate-secret'],
            'DELETE /v1/webhook-endpoints/{id}' => ['DELETE', '/v1/webhook-endpoints/w0000000-0000-4000-8000-0000000000a1'],
        ];
    }

    public function test_respostas_v1_nao_emitem_set_cookie_de_sessao(): void
    {
        foreach ([
            ['GET', '/v1/orders'],
            ['GET', '/v1/orders/0a000000-0000-4000-8000-0000000000a1'],
            ['PUT', '/v1/orders/0a000000-0000-4000-8000-0000000000a1'],
            ['PATCH', '/v1/orders/0a000000-0000-4000-8000-0000000000a1'],
            ['DELETE', '/v1/orders/0a000000-0000-4000-8000-0000000000a1'],
            ['GET', '/v1/reports/abc'],
        ] as [$metodo, $caminho]) {
            $resposta = $this->call(
                $metodo,
                $caminho,
                [],
                [],
                [],
                ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
                $metodo === 'GET' || $metodo === 'DELETE' ? null : json_encode(['notes' => 'sintetica'])
            );
            // Sem credencial: 401 do fleetbase.api, mas sem Set-Cookie de sessão.
            $resposta->assertStatus(401);
            $this->assertEmpty($resposta->headers->all('set-cookie'), "Set-Cookie vazou em {$metodo} {$caminho}");
        }

        // Middleware puro: remove Set-Cookie em /v1/* e /int/v1/* (Z1/ADV-API-15).
        $mw = new \App\Http\Middleware\StripApiSessionCookie();
        foreach (['/v1/orders', '/int/v1/orders'] as $caminho) {
            $resp = $mw->handle(
                \Illuminate\Http\Request::create($caminho, 'GET'),
                fn ($r) => new \Illuminate\Http\Response('ok', 200, ['Set-Cookie' => 'nexus=x; Path=/'])
            );
            $this->assertSame([], $resp->headers->all('set-cookie'), "Set-Cookie vazou em {$caminho}");
        }
        // Fora da API tokenizada, o cookie de sessão continua sendo preservado.
        $fora = $mw->handle(
            \Illuminate\Http\Request::create('/app', 'GET'),
            fn ($r) => new \Illuminate\Http\Response('ok', 200, ['Set-Cookie' => 'nexus=x; Path=/'])
        );
        $this->assertNotEmpty($fora->headers->all('set-cookie'));

        // Integração: 401 em /int/v1/* também não emite Set-Cookie.
        $int401 = $this->call(
            'GET',
            '/int/v1/orders/0b000000-0000-4000-8000-0000000000b1',
            [],
            [],
            [],
            ['HTTP_ACCEPT' => 'application/json']
        );
        $int401->assertStatus(401);
        $this->assertEmpty($int401->headers->all('set-cookie'));
    }

    public function test_destroy_de_recurso_de_outra_company_responde_404_sem_delete(): void
    {
        session(['company' => 'a0000000-0000-4000-8000-000000000001']);
        $ctrl = new class extends OrdersG2Controller {
            public function __construct() {}
            protected function findOrder(string $id, array $with = [], array $withCount = []): \Fleetbase\FleetOps\Models\Order
            {
                throw (new \Illuminate\Database\Eloquent\ModelNotFoundException())->setModel(\Fleetbase\FleetOps\Models\Order::class, [$id]);
            }
        };
        $res = $ctrl->destroy(
            '0b000000-0000-4000-8000-0000000000b1',
            \Illuminate\Http\Request::create('/v1/orders/0b000000-0000-4000-8000-0000000000b1', 'DELETE')
        );
        $this->assertSame(404, $res->getStatusCode());
        $this->assertSame(['error' => 'Order resource not found.'], $res->getData(true));
    }

    public function test_get_orders_sort_invalido_responde_422_nunca_500(): void
    {
        foreach ([
            'id;DROP TABLE orders',
            'id;DROP%20TABLE%20orders',
            'id desc',
            'id,notes;select 1',
            'status:lado',
            '-id;--',
        ] as $sort) {
            $resposta = $this->call(
                'GET',
                '/v1/orders?sort=' . $sort,
                [],
                [],
                [],
                ['HTTP_ACCEPT' => 'application/json']
            );
            $resposta->assertStatus(422);
            $resposta->assertHeader('Cache-Control', 'no-store, private');
            $this->assertSame(['error' => 'Parâmetro sort inválido.'], $resposta->json());
        }

        // Sort válido não é barrado pelo middleware: sem credencial → 401.
        foreach (['-created_at', 'status:desc', 'internal_id', 'latest', 'created_at,id'] as $sort) {
            $resposta = $this->call(
                'GET',
                '/v1/orders?sort=' . $sort,
                [],
                [],
                [],
                ['HTTP_ACCEPT' => 'application/json']
            );
            $resposta->assertStatus(401);
        }
    }

    public function test_get_order_por_id_usa_controller_g2_com_fleetbase_api(): void
    {
        $rota = null;
        foreach (Route::getRoutes() as $r) {
            if ('/' . ltrim($r->uri(), '/') !== '/v1/orders/{id}') {
                continue;
            }
            foreach ($r->methods() as $m) {
                if ($m === 'GET') {
                    $rota = $r;
                }
            }
        }
        $this->assertNotNull($rota, 'GET /v1/orders/{id} ausente');
        $this->assertContains('fleetbase.api', $rota->gatherMiddleware());
        $action = $rota->getActionName();
        $this->assertStringContainsString(OrdersG2Controller::class, $action);
        $this->assertStringContainsString('show', $action);

        // ADV-API-12: DELETE /v1/orders/{id} também usa o controller G2 escopado.
        $delete = null;
        foreach (Route::getRoutes() as $r) {
            if ('/' . ltrim($r->uri(), '/') === '/v1/orders/{id}' && in_array('DELETE', $r->methods(), true)) {
                $delete = $r;
            }
        }
        $this->assertNotNull($delete, 'DELETE /v1/orders/{id} ausente');
        $this->assertContains('fleetbase.api', $delete->gatherMiddleware());
        $this->assertStringContainsString(OrdersG2Controller::class, $delete->getActionName());
        $this->assertStringContainsString('destroy', $delete->getActionName());
    }
}
