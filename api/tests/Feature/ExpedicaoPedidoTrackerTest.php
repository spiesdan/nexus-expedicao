<?php

namespace Tests\Feature;

use App\Support\Expedicao\Tracker\PedidoTrackerContrato;
use Fleetbase\Http\Middleware\EnsureFleetbaseConfigured;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/**
 * Tracker de cliente: GET /v1/expedicao/orders/{id}/tracker (guarda própria,
 * sem fleetbase.api; CI sem MySQL usa contrato fake para provar status/headers
 * e rate limit). Resolução real de PAT/posse é medida no staging/G2.
 */
class ExpedicaoPedidoTrackerTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config([
            'cache.default' => 'array',
            'expedicao.tracker.rate' => ['window' => 60, 'token' => 500, 'ip' => 500, 'global' => 500],
        ]);
        Cache::flush();
        if (class_exists(EnsureFleetbaseConfigured::class)) {
            $p = new \ReflectionProperty(EnsureFleetbaseConfigured::class, 'configured');
            $p->setAccessible(true);
            $p->setValue(null, true);
        }
    }

    protected function tearDown(): void
    {
        Cache::flush();
        parent::tearDown();
    }

    private function pedir(string $id, ?string $bearer = null)
    {
        $server = ['HTTP_ACCEPT' => 'application/json'];
        if ($bearer !== null) {
            $server['HTTP_AUTHORIZATION'] = 'Bearer '.$bearer;
        }

        return $this->call('GET', '/v1/expedicao/orders/'.$id.'/tracker', [], [], [], $server);
    }

    public function test_sem_bearer_401_com_headers_de_seguranca(): void
    {
        $r = $this->pedir('ord-1');
        $r->assertStatus(401)
            ->assertHeader('Cache-Control', 'no-store, private')
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('Referrer-Policy', 'no-referrer');
        $this->assertSame(['error' => 'Credencial inválida.'], $r->json());
    }

    public function test_resposta_200_e_404_uniforme_pelo_contrato(): void
    {
        $this->app->instance(PedidoTrackerContrato::class, new class implements PedidoTrackerContrato {
            public function consultar(string $bearer, string $id): array
            {
                if ($id === 'ord-1') {
                    return ['status' => 200, 'corpo' => ['numero' => 'SYNTH-ORD-A-0001', 'status' => 'created', 'atualizado_em' => '2026-12-27T10:45:00+00:00', 'eventos' => []]];
                }

                return ['status' => 404, 'corpo' => ['error' => 'Not Found.']];
            }
        });
        $ok = $this->pedir('ord-1', '1|aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
        $ok->assertStatus(200)->assertHeader('Cache-Control', 'no-store, private')->assertJsonPath('numero', 'SYNTH-ORD-A-0001');
        $this->assertSame(['numero', 'status', 'atualizado_em', 'eventos'], array_keys($ok->json()));

        $r1 = $this->pedir('ord-de-B', '1|aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
        $r2 = $this->pedir('inexistente', '1|aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
        $r1->assertStatus(404);
        $r2->assertStatus(404);
        $this->assertSame($r1->getContent(), $r2->getContent());
    }

    public function test_401_e_503_do_contrato_e_cache_null_503(): void
    {
        $this->app->instance(PedidoTrackerContrato::class, new class implements PedidoTrackerContrato {
            public function consultar(string $bearer, string $id): array
            {
                return ['status' => 401, 'corpo' => ['error' => 'Credencial inválida.']];
            }
        });
        $this->pedir('ord-1', 'token-forjado')->assertStatus(401);

        config(['cache.default' => 'null']);
        $this->pedir('ord-1', 'token-forjado')->assertStatus(503);
        $this->pedir('ord-1')->assertStatus(503);
    }

    public function test_rate_limit_por_token_429_com_retry_after(): void
    {
        config(['expedicao.tracker.rate.token' => 2]);
        $this->app->instance(PedidoTrackerContrato::class, new class implements PedidoTrackerContrato {
            public function consultar(string $bearer, string $id): array
            {
                return ['status' => 401, 'corpo' => ['error' => 'Credencial inválida.']];
            }
        });
        $this->pedir('ord-1', '1|aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')->assertStatus(401);
        $this->pedir('ord-1', '1|aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')->assertStatus(401);
        $r = $this->pedir('ord-1', '1|aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
        $r->assertStatus(429)->assertHeader('Cache-Control', 'no-store, private');
        $this->assertGreaterThan(0, (int) $r->headers->get('Retry-After'));
    }
}
