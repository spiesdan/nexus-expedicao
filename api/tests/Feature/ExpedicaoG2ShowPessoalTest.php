<?php

namespace Tests\Feature;

use App\Http\Controllers\Expedicao\G2\OrdersG2Controller;
use App\Http\Middleware\ExpedicaoGatePersonalAccessToken;
use Fleetbase\FleetOps\Models\Contact;
use Fleetbase\FleetOps\Models\Driver;
use Fleetbase\FleetOps\Models\Order;
use Fleetbase\Models\User;
use Fleetbase\Support\Auth;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Request;
use Illuminate\Routing\Route;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

/**
 * Z1 (zona v0.1.11) — GET /v1/orders/{id} com PAT de motorista/cliente:
 * lê o próprio pedido na própria company (200); pedido de outra company,
 * inexistente ou de outro motorista/cliente → 404 uniforme (mesmo corpo);
 * escrita (destroy/update/bulk/...) continua 403; PAT comum/membro segue 403.
 */
class ExpedicaoG2ShowPessoalTest extends TestCase
{
    public const COMPANY_A = 'a0000000-0000-4000-8000-000000000001';
    public const COMPANY_B = 'b0000000-0000-4000-8000-000000000002';
    public const USER_DRIVER = 'd1000000-0000-4000-8000-0000000000a1';
    public const USER_CUSTOMER = 'c1000000-0000-4000-8000-0000000000a1';
    public const USER_MEMBER = 'e1000000-0000-4000-8000-0000000000a1';
    public const DRIVER_ID = 'd0000000-0000-4000-8000-0000000000a1';
    public const CONTACT_ID = 'c0000000-0000-4000-8000-0000000000a1';
    public const ORDER_OWN_DRIVER = '0a000000-0000-4000-8000-0000000000a1';
    public const ORDER_OWN_CUSTOMER = '0a000000-0000-4000-8000-0000000000a2';
    public const ORDER_OTHER = '0a000000-0000-4000-8000-0000000000a3';
    public const ORDER_B = '0b000000-0000-4000-8000-0000000000b1';

    private function user(string $uuid, string $type, string $company = self::COMPANY_A): User
    {
        $u = new User();
        $u->forceFill([
            'uuid' => $uuid,
            'type' => $type,
            'status' => 'active',
            'company_uuid' => $company,
            'deleted_at' => null,
        ]);

        return $u;
    }

    private function pat(User $user, string $name = 'synthetic-token'): PersonalAccessToken
    {
        $pat = new PersonalAccessToken(['name' => $name, 'abilities' => []]);
        $pat->setRelation('tokenable', $user);

        return $pat;
    }

    private function request(string $method, string $id, PersonalAccessToken $pat): Request
    {
        $request = Request::create('/v1/orders/'.$id, $method);
        Auth::markPersonalAccessToken($request, $pat);

        return $request;
    }

    private function controller(): OrdersG2Controller
    {
        return new class extends OrdersG2Controller {
            /** @var list<string> */
            public array $buscados = [];

            public function __construct() {}

            protected function driverDoToken(User $user): ?Driver
            {
                $d = new Driver();
                $d->forceFill(['uuid' => ExpedicaoG2ShowPessoalTest::DRIVER_ID, 'user_uuid' => $user->uuid, 'company_uuid' => $user->company_uuid]);

                return $d;
            }

            protected function contatoDoToken(User $user, PersonalAccessToken $pat): ?Contact
            {
                $c = new Contact();
                $c->forceFill(['uuid' => ExpedicaoG2ShowPessoalTest::CONTACT_ID, 'user_uuid' => $user->uuid, 'type' => 'customer', 'company_uuid' => $user->company_uuid]);

                return $c;
            }

            protected function findOrder(string $id, array $with = [], array $withCount = []): Order
            {
                $this->buscados[] = $id;
                if (session('company') !== 'a0000000-0000-4000-8000-000000000001'
                    || !in_array($id, ['0a000000-0000-4000-8000-0000000000a1', '0a000000-0000-4000-8000-0000000000a2', '0a000000-0000-4000-8000-0000000000a3'], true)) {
                    throw (new ModelNotFoundException())->setModel(Order::class, [$id]);
                }
                $o = new Order();
                $o->forceFill([
                    'uuid' => $id,
                    'company_uuid' => session('company'),
                    'customer_uuid' => $id === '0a000000-0000-4000-8000-0000000000a2' ? 'c0000000-0000-4000-8000-0000000000a1' : 'c0000000-0000-4000-8000-000000000099',
                    'driver_assigned_uuid' => $id === '0a000000-0000-4000-8000-0000000000a1' ? 'd0000000-0000-4000-8000-0000000000a1' : null,
                    'adhoc' => false,
                    'status' => 'created',
                    'public_id' => 'order_'.$id,
                    'internal_id' => 'SYNTH-ORD-'.$id,
                ]);

                return $o;
            }

            protected function orderResource(Order $order)
            {
                return response()->json(['data' => ['id' => $order->public_id, 'internal_id' => $order->internal_id]]);
            }
        };
    }

    public function test_driver_pat_le_pedido_proprio_200_e_outro_ou_cross_company_404_uniforme(): void
    {
        session(['company' => self::COMPANY_A]);
        $pat = $this->pat($this->user(self::USER_DRIVER, 'driver'), self::DRIVER_ID);

        $own = $this->controller()->show(self::ORDER_OWN_DRIVER, $this->request('GET', self::ORDER_OWN_DRIVER, $pat));
        $this->assertSame(200, $own->getStatusCode());

        foreach ([self::ORDER_OTHER => 'outro pedido da mesma company', self::ORDER_B => 'outra company'] as $id => $rotulo) {
            $ctrl = $this->controller();
            $res = $ctrl->show($id, $this->request('GET', $id, $pat));
            $this->assertSame(404, $res->getStatusCode(), "driver {$rotulo} deve ser 404");
            $this->assertSame(['error' => 'Order resource not found.'], $res->getData(true));
        }
    }

    public function test_customer_pat_le_proprio_pedido_200_e_outro_ou_cross_company_404_uniforme(): void
    {
        session(['company' => self::COMPANY_A]);
        $pat = $this->pat($this->user(self::USER_CUSTOMER, 'customer'), self::CONTACT_ID);

        $own = $this->controller()->show(self::ORDER_OWN_CUSTOMER, $this->request('GET', self::ORDER_OWN_CUSTOMER, $pat));
        $this->assertSame(200, $own->getStatusCode());

        $ctrl = $this->controller();
        $res = $ctrl->show(self::ORDER_OTHER, $this->request('GET', self::ORDER_OTHER, $pat));
        $this->assertSame(404, $res->getStatusCode());
        $this->assertSame(['error' => 'Order resource not found.'], $res->getData(true));

        $ctrlB = $this->controller();
        $resB = $ctrlB->show(self::ORDER_B, $this->request('GET', self::ORDER_B, $pat));
        $this->assertSame(404, $resB->getStatusCode());
        $this->assertSame($res->getContent(), $resB->getContent());
    }

    public function test_pat_de_membro_comum_ou_sem_vinculo_continua_403(): void
    {
        session(['company' => self::COMPANY_A]);
        foreach ([
            'membro da company' => $this->pat($this->user(self::USER_MEMBER, 'user'), 'member-token'),
            'driver de outra company' => $this->pat($this->user(self::USER_DRIVER, 'driver', self::COMPANY_B), self::DRIVER_ID),
        ] as $rotulo => $pat) {
            $res = $this->controller()->show(self::ORDER_OWN_DRIVER, $this->request('GET', self::ORDER_OWN_DRIVER, $pat));
            $this->assertSame(403, $res->getStatusCode(), "{$rotulo} deveria ser 403");
        }
    }

    public function test_escrita_com_pat_de_motorista_ou_cliente_continua_403(): void
    {
        session(['company' => self::COMPANY_A]);
        foreach ([
            $this->pat($this->user(self::USER_DRIVER, 'driver'), self::DRIVER_ID),
            $this->pat($this->user(self::USER_CUSTOMER, 'customer'), self::CONTACT_ID),
        ] as $pat) {
            $ctrl = $this->controller();
            $res = $ctrl->destroy(self::ORDER_OWN_DRIVER, $this->request('DELETE', self::ORDER_OWN_DRIVER, $pat));
            $this->assertSame(403, $res->getStatusCode());
            $this->assertSame([], $ctrl->buscados, 'destroy com PAT pessoal não pode buscar/apagar');
        }
    }

    public function test_gate_wrapper_deixa_pat_customer_chegar_ao_show(): void
    {
        $user = $this->user(self::USER_CUSTOMER, 'customer');
        $req = $this->request('GET', self::ORDER_OWN_CUSTOMER, $this->pat($user, self::CONTACT_ID));
        $route = new Route(['GET'], 'v1/orders/{id}', ['controller' => OrdersG2Controller::class.'@show']);
        $req->setRouteResolver(fn () => $route);

        $visto = false;
        $mw = new ExpedicaoGatePersonalAccessToken();
        $res = $mw->handle($req, function () use (&$visto) {
            $visto = true;

            return 'next';
        });
        $this->assertSame('next', $res);
        $this->assertTrue($visto);
    }
}
