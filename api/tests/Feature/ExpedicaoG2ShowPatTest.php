<?php

namespace Tests\Feature;

use App\Http\Controllers\Expedicao\G2\OrdersG2Controller;
use App\Support\Expedicao\Sso\EscopoTokenSso;
use Fleetbase\FleetOps\Models\Order;
use Fleetbase\Support\Auth;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

/**
 * SEG-ZONA-07 (v0.1.10): PAT nexus-sso já validado pelo RestrictNexusSsoToken
 * (atributo server-side `expedicao.sso.validada === true`) passa pelo gate de
 * PAT dos controllers G2, e a allowlist método+rota+escopo do middleware
 * separa viewer/agent/manager (leitura, escrita, dispatch, manage). Qualquer
 * outro PAT (motorista/cliente/comum) ou PAT sem o atributo continua 403.
 *
 * Sem banco: findOrder é substituído no controller por um fake limitado à
 * company da sessão; a resolução real por uuid/public_id/internal_id é a
 * mesma de OrdersG2Controller::findOrder.
 */
class ExpedicaoG2ShowPatTest extends TestCase
{
    private const COMPANY_A = 'a0000000-0000-4000-8000-000000000001';
    private const ORG = '0a000000-0000-4000-8000-0000000000aa';
    private const JTI = 'f0000000-0000-4000-8000-000000000001';

    private const ID_UUID = '0a000000-0000-4000-8000-0000000000a1';
    private const ID_PUBLIC = 'order_abc123def0';
    private const ID_INTERNAL = 'SYNTH-ORD-A-0001';
    private const ID_B = '0b000000-0000-4000-8000-0000000000b1';

    /** @return list<string> */
    private function abilities(string $role): array
    {
        $scopes = match ($role) {
            'viewer' => ['expedicao:read'],
            'agent' => ['expedicao:read', 'expedicao:write', 'expedicao:dispatch'],
            'manager' => ['expedicao:read', 'expedicao:write', 'expedicao:dispatch', 'expedicao:manage'],
            default => [],
        };
        $abilities = [
            'nexus-sso',
            'nexus-org:'.self::ORG,
            'nexus-company:'.self::COMPANY_A,
            'nexus-role:'.$role,
            'nexus-jti:'.self::JTI,
        ];
        foreach ($scopes as $scope) {
            $abilities[] = 'nexus-scope:'.$scope;
        }

        return $abilities;
    }

    /** @param bool|null $validado null = sem atributo; true/false = atributo do middleware */
    private function request(string $method, string $id, array $abilities = [], ?bool $validado = true): Request
    {
        $request = Request::create('/v1/orders/'.$id, $method);
        if ($abilities !== []) {
            $token = new PersonalAccessToken(['name' => 'nexus-sso:teste', 'abilities' => $abilities]);
            Auth::markPersonalAccessToken($request, $token);
        }
        if ($validado !== null) {
            $request->attributes->set('expedicao.sso.validada', $validado);
        }

        return $request;
    }

    private function controller(): OrdersG2Controller
    {
        return new class extends OrdersG2Controller {
            /** @var list<string> */
            public array $buscados = [];

            public function __construct() {}

            protected function findOrder(string $id, array $with = [], array $withCount = []): Order
            {
                $this->buscados[] = $id;
                $company = session('company');
                $daA = $company === 'a0000000-0000-4000-8000-000000000001'
                    && in_array($id, ['0a000000-0000-4000-8000-0000000000a1', 'order_abc123def0', 'SYNTH-ORD-A-0001'], true);
                if (!$daA) {
                    throw (new ModelNotFoundException())->setModel(Order::class, [$id]);
                }
                $order = new Order();
                $order->uuid = '0a000000-0000-4000-8000-0000000000a1';
                $order->public_id = 'order_abc123def0';
                $order->internal_id = 'SYNTH-ORD-A-0001';

                return $order;
            }

            protected function orderResource(Order $order)
            {
                return response()->json([
                    'data' => [
                        'id' => $order->public_id ?? $order->uuid,
                        'internal_id' => $order->internal_id,
                    ],
                ]);
            }
        };
    }

    public function test_viewer_agent_manager_pat_nexus_sso_validado_leem_pedido_da_propria_company_por_uuid_public_id_internal_id(): void
    {
        session(['company' => self::COMPANY_A]);

        foreach (['viewer', 'agent', 'manager'] as $role) {
            foreach ([self::ID_UUID, self::ID_PUBLIC, self::ID_INTERNAL] as $id) {
                $ctrl = $this->controller();
                $res = $ctrl->show($id, $this->request('GET', $id, $this->abilities($role)));
                $this->assertSame(200, $res->getStatusCode(), "{$role} GET {$id} deveria ser 200");
                $this->assertSame([$id], $ctrl->buscados);
                $this->assertSame('order_abc123def0', $res->getData(true)['data']['id']);
            }
        }
    }

    public function test_cross_company_e_inexistente_dao_404_uniforme_sem_vazar(): void
    {
        session(['company' => self::COMPANY_A]);
        $ctrlB = $this->controller();
        $resB = $ctrlB->show(self::ID_B, $this->request('GET', self::ID_B, $this->abilities('viewer')));

        $ctrlX = $this->controller();
        $resX = $ctrlX->show('inexistente', $this->request('GET', 'inexistente', $this->abilities('manager')));

        $this->assertSame(404, $resB->getStatusCode());
        $this->assertSame(404, $resX->getStatusCode());
        $this->assertSame(['error' => 'Order resource not found.'], $resB->getData(true));
        $this->assertSame($resX->getContent(), $resB->getContent());
        $this->assertSame([self::ID_B], $ctrlB->buscados);
    }

    public function test_pat_nao_console_ou_sem_atributo_validado_fica_403(): void
    {
        session(['company' => self::COMPANY_A]);

        $casos = [
            'driver' => [['driver'], null],
            'customer' => [['customer'], null],
            'personal comum' => [['order:read'], null],
            'nexus-sso sem atributo do middleware' => [$this->abilities('viewer'), null],
            'nexus-sso viewer com atributo false' => [$this->abilities('viewer'), false],
            'nexus-sso manager com atributo false' => [$this->abilities('manager'), false],
        ];

        foreach ($casos as $rotulo => [$abilities, $validado]) {
            $ctrl = $this->controller();
            $res = $ctrl->show(
                self::ID_UUID,
                $this->request('GET', self::ID_UUID, $abilities, $validado)
            );
            $this->assertSame(403, $res->getStatusCode(), "{$rotulo} deveria ser 403");
            $this->assertSame(
                ['error' => "This endpoint needs the organization's API key."],
                $res->getData(true)
            );
            $this->assertSame([], $ctrl->buscados, "{$rotulo} não pode consultar antes do 403");
        }
    }

    public function test_api_key_sem_pat_continua_lendo_200(): void
    {
        session(['company' => self::COMPANY_A]);
        $ctrl = $this->controller();
        $res = $ctrl->show(self::ID_UUID, $this->request('GET', self::ID_UUID, [], null));
        $this->assertSame(200, $res->getStatusCode());
        $this->assertSame([self::ID_UUID], $ctrl->buscados);
    }

    public function test_matriz_allowlist_pat_nexus_sso_por_papel(): void
    {
        $viewer = EscopoTokenSso::analisar($this->abilities('viewer'));
        $agent = EscopoTokenSso::analisar($this->abilities('agent'));
        $manager = EscopoTokenSso::analisar($this->abilities('manager'));
        $this->assertNotNull($viewer);
        $this->assertNotNull($agent);
        $this->assertNotNull($manager);

        $esperado = [
            'viewer' => [
                ['GET', 'v1/orders', true],
                ['GET', 'v1/orders/'.self::ID_PUBLIC, true],
                ['POST', 'v1/orders', false],
                ['PUT', 'v1/orders/'.self::ID_PUBLIC, false],
                ['PATCH', 'v1/orders/'.self::ID_PUBLIC, false],
                ['DELETE', 'v1/orders/'.self::ID_PUBLIC, false],
                ['POST', 'v1/orders/'.self::ID_PUBLIC.'/publish', false],
                ['POST', 'v1/orders/'.self::ID_PUBLIC.'/dispatch', false],
            ],
            'agent' => [
                ['GET', 'v1/orders', true],
                ['GET', 'v1/orders/'.self::ID_PUBLIC, true],
                ['POST', 'v1/orders', true],
                ['PUT', 'v1/orders/'.self::ID_PUBLIC, true],
                ['PATCH', 'v1/orders/'.self::ID_PUBLIC, true],
                ['DELETE', 'v1/orders/'.self::ID_PUBLIC, false],
                ['POST', 'v1/orders/'.self::ID_PUBLIC.'/publish', false],
                ['POST', 'v1/orders/'.self::ID_PUBLIC.'/dispatch', true],
            ],
            'manager' => [
                ['GET', 'v1/orders', true],
                ['GET', 'v1/orders/'.self::ID_PUBLIC, true],
                ['POST', 'v1/orders', true],
                ['PUT', 'v1/orders/'.self::ID_PUBLIC, true],
                ['PATCH', 'v1/orders/'.self::ID_PUBLIC, true],
                ['DELETE', 'v1/orders/'.self::ID_PUBLIC, true],
                ['POST', 'v1/orders/'.self::ID_PUBLIC.'/publish', true],
                ['POST', 'v1/orders/'.self::ID_PUBLIC.'/dispatch', true],
            ],
        ];
        $tokens = ['viewer' => $viewer, 'agent' => $agent, 'manager' => $manager];
        foreach ($esperado as $papel => $casos) {
            foreach ($casos as [$metodo, $caminho, $esperadoBool]) {
                $this->assertSame(
                    $esperadoBool,
                    EscopoTokenSso::permitir($tokens[$papel], $metodo, $caminho),
                    "{$papel} {$metodo} {$caminho}"
                );
            }
        }

        // Rotas fora da allowlist (bulk/import/export/for-assign/clone/Recursos/Reports)
        // são 403 para qualquer papel SSO (o middleware nega antes do controller).
        $foraDaAllowlist = [
            ['POST', 'v1/orders/bulk'],
            ['POST', 'v1/orders/import'],
            ['POST', 'v1/orders/export'],
            ['POST', 'v1/orders/'.self::ID_PUBLIC.'/for-assign'],
            ['POST', 'v1/orders/'.self::ID_PUBLIC.'/clone'],
            ['GET', 'v1/proofs/'.self::ID_PUBLIC],
            ['GET', 'v1/positions/'.self::ID_PUBLIC],
            ['GET', 'v1/documents/'.self::ID_PUBLIC],
            ['GET', 'v1/reports/'.self::ID_PUBLIC],
            ['POST', 'v1/reports/export'],
        ];
        foreach ($tokens as $papel => $token) {
            foreach ($foraDaAllowlist as [$metodo, $caminho]) {
                $this->assertFalse(
                    EscopoTokenSso::permitir($token, $metodo, $caminho),
                    "{$papel} {$metodo} {$caminho} deveria ser 403"
                );
            }
        }
    }

    public function test_gate_de_pat_aceita_sso_validado_em_escrita_do_escopo_do_manager(): void
    {
        session(['company' => self::COMPANY_A]);
        $ctrl = $this->controller();
        $res = $ctrl->destroy(self::ID_B, $this->request('DELETE', self::ID_B, $this->abilities('manager')));

        // Gate de PAT liberou (senão 403 antes de findOrder); o fake devolve 404
        // de pedido inexistente/fora da company e nada é apagado no banco.
        $this->assertSame(404, $res->getStatusCode());
        $this->assertSame([self::ID_B], $ctrl->buscados);
    }

    public function test_caminho_buscarPedidoBff_publish_do_console(): void
    {
        // O BFF buscarPedidoBff (Nexus) usa o PAT nexus-sso do console: GET
        // /v1/orders/{id} resolve 200 na company; manager publica (manage) e
        // agent despacha (dispatch); viewer lê mas não publica/despacha.
        session(['company' => self::COMPANY_A]);

        $viewer = EscopoTokenSso::analisar($this->abilities('viewer'));
        $agent = EscopoTokenSso::analisar($this->abilities('agent'));
        $manager = EscopoTokenSso::analisar($this->abilities('manager'));
        $this->assertNotNull($viewer);
        $this->assertNotNull($agent);
        $this->assertNotNull($manager);
        $this->assertTrue(EscopoTokenSso::permitir($viewer, 'GET', 'v1/orders/'.self::ID_PUBLIC));
        $this->assertFalse(EscopoTokenSso::permitir($viewer, 'POST', 'v1/orders/'.self::ID_PUBLIC.'/publish'));
        $this->assertTrue(EscopoTokenSso::permitir($manager, 'GET', 'v1/orders/'.self::ID_PUBLIC));
        $this->assertTrue(EscopoTokenSso::permitir($manager, 'POST', 'v1/orders/'.self::ID_PUBLIC.'/publish'));
        $this->assertTrue(EscopoTokenSso::permitir($manager, 'POST', 'v1/orders/'.self::ID_PUBLIC.'/dispatch'));
        $this->assertTrue(EscopoTokenSso::permitir($agent, 'POST', 'v1/orders/'.self::ID_PUBLIC.'/dispatch'));

        $ctrl = $this->controller();
        $get = $ctrl->show(self::ID_PUBLIC, $this->request('GET', self::ID_PUBLIC, $this->abilities('manager')));
        $this->assertSame(200, $get->getStatusCode());
        $this->assertSame('order_abc123def0', $get->getData(true)['data']['id']);
    }
}
