<?php

namespace Tests\Feature;

use App\Support\Expedicao\Sso\EmissorTokenSso;
use App\Support\Expedicao\Sso\SsoIndisponivelException;
use App\Support\Expedicao\Sso\SsoVinculoInvalidoException;
use Fleetbase\Http\Middleware\EnsureFleetbaseConfigured;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * A-03b: POST /int/v1/expedicao/sso/exchange sem banco (CI da zona nao sobe
 * MySQL). Cobre registro, fail-closed 503, body estrito/limites, 401 uniforme,
 * replay do jti, resposta exata {token,expires_in}, headers no-store e rate
 * limit. A emissao real (Sanctum PAT/DB) e medida no staging/G2.
 */
class ExpedicaoSsoExchangeTest extends TestCase
{
    private string $privatePem = '';
    private string $publicPem;
    private int $agora;

    protected function setUp(): void
    {
        parent::setUp();
        $this->agora = time();
        $priv = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_ED25519]);
        openssl_pkey_export($priv, $this->privatePem);
        $this->publicPem = openssl_pkey_get_details($priv)['key'];
        config([
            'cache.default' => 'array',
            'expedicao.sso.public_keys' => json_encode([
                'v1' => ['alg' => 'EdDSA', 'public_key_pem' => $this->publicPem],
            ]),
            'expedicao.sso.active_kid' => 'v1',
            'expedicao.sso.token_ttl' => 1200,
            'expedicao.sso.max_body_bytes' => 16384,
            'expedicao.sso.rate' => [
                'window' => 60,
                'pre_ip' => 500,
                'invalid' => 500,
                'invalid_global' => 500,
                'valid' => 500,
            ],
        ]);
        Cache::flush();
        $this->marcarFleetbaseConfigurado();
    }

    protected function tearDown(): void
    {
        Cache::flush();
        parent::tearDown();
    }

    private function marcarFleetbaseConfigurado(): void
    {
        if (!class_exists(EnsureFleetbaseConfigured::class)) {
            return;
        }
        $p = new \ReflectionProperty(EnsureFleetbaseConfigured::class, 'configured');
        $p->setAccessible(true);
        $p->setValue(null, true);
    }

    private function b64(string $d): string
    {
        return rtrim(strtr(base64_encode($d), '+/', '-_'), '=');
    }

    private function jwt(array $over = [], ?int $iat = null): string
    {
        $iat ??= $this->agora;
        $claims = array_replace([
            'iss' => 'nexus', 'aud' => 'expedicao',
            'sub' => 'e0000000-0000-4000-8000-0000000000a1',
            'company_uuid' => 'a0000000-0000-4000-8000-000000000001',
            'org_id' => '0a000000-0000-4000-8000-0000000000aa',
            'role' => 'manager',
            'scope' => ['expedicao:read', 'expedicao:write', 'expedicao:dispatch', 'expedicao:manage'],
            'jti' => 'f0000000-0000-4000-8000-000000000001',
            'iat' => $iat, 'nbf' => $iat, 'exp' => $iat + 45,
        ], $over);
        $h = $this->b64(json_encode(['alg' => 'EdDSA', 'kid' => 'v1', 'typ' => 'JWT']));
        $p = $this->b64(json_encode($claims));
        openssl_sign($h.'.'.$p, $sig, $this->privatePem, 0);

        return $h.'.'.$p.'.'.$this->b64($sig);
    }

    private function enviar(string $body, string $contentType = 'application/json')
    {
        return $this->call('POST', '/int/v1/expedicao/sso/exchange', [], [], [], [
            'CONTENT_TYPE' => $contentType,
            'HTTP_ACCEPT' => 'application/json',
        ], $body);
    }

    private function fakeEmitter(array $resultado = ['token' => '1|aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'expires_in' => 1200])
    {
        $fake = new class($resultado) implements EmissorTokenSso {
            public int $chamadas = 0;
            public function __construct(private array $resultado) {}
            public function emitir(array $claims): array { $this->chamadas++; return $this->resultado; }
        };
        $this->app->instance(EmissorTokenSso::class, $fake);

        return $fake;
    }

    public function test_rotas_sso_e_tracker_registradas(): void
    {
        $achou = [];
        foreach (Route::getRoutes() as $rota) {
            $uri = '/'.ltrim($rota->uri(), '/');
            foreach ($rota->methods() as $m) {
                if (in_array($m, ['HEAD', 'OPTIONS'], true)) continue;
                $achou[$m.' '.$uri] = true;
            }
        }
        $this->assertArrayHasKey('POST /int/v1/expedicao/sso/exchange', $achou);
        $this->assertArrayHasKey('GET /v1/expedicao/orders/{id}/tracker', $achou);
        $this->assertArrayNotHasKey('GET /int/v1/expedicao/sso/exchange', $achou);
    }

    public function test_sem_chaves_ou_kid_ativo_invalido_e_cache_nao_compartilhado_dao_503(): void
    {
        config(['expedicao.sso.public_keys' => '']);
        $this->enviar('{"assertion":"a"}')->assertStatus(503)->assertHeader('Cache-Control', 'no-store, private');

        config(['expedicao.sso.public_keys' => json_encode(['v1' => ['alg' => 'EdDSA', 'public_key_pem' => $this->publicPem]]), 'expedicao.sso.active_kid' => 'v2']);
        $this->enviar('{"assertion":"a"}')->assertStatus(503);

        config(['expedicao.sso.active_kid' => 'v1', 'cache.default' => 'null']);
        $this->enviar('{"assertion":"a"}')->assertStatus(503);
    }

    public function test_body_estrito_e_limites(): void
    {
        $this->enviar('{"assertion":"a"}', 'text/plain')->assertStatus(415);
        $this->enviar(json_encode(['assertion' => str_repeat('a', 17000)]))->assertStatus(413);
        $this->enviar('{invalido')->assertStatus(400);
        $this->enviar(json_encode(['assertion' => 'a', 'organization_id' => 'x']))->assertStatus(422);
        $this->enviar(json_encode(['assertion' => 'curta']))->assertStatus(422);
        $this->enviar('[]')->assertStatus(422);
    }

    public function test_asserco_invalida_e_401_uniforme_sem_token(): void
    {
        $r = $this->enviar(json_encode(['assertion' => str_repeat('a', 40)]));
        $r->assertStatus(401)->assertHeader('Cache-Control', 'no-store, private')
            ->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->assertStringNotContainsString('token', $r->getContent());

        $expirada = $this->jwt(['iat' => $this->agora - 120, 'nbf' => $this->agora - 120, 'exp' => $this->agora - 75]);
        $this->enviar(json_encode(['assertion' => $expirada]))->assertStatus(401);
        $especo = $this->jwt(['role' => 'viewer']);
        $this->enviar(json_encode(['assertion' => $especo]))->assertStatus(401);
    }

    public function test_asserco_valida_resposta_exata_e_replay_do_jti_da_401(): void
    {
        $fake = $this->fakeEmitter();
        $assertion = $this->jwt();
        $r = $this->enviar(json_encode(['assertion' => $assertion]));
        $r->assertStatus(200)
            ->assertHeader('Cache-Control', 'no-store, private')
            ->assertHeader('Pragma', 'no-cache')
            ->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->assertSame(
            ['token' => '1|aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'expires_in' => 1200],
            json_decode($r->getContent(), true)
        );
        $this->assertSame(1, $fake->chamadas);

        $this->enviar(json_encode(['assertion' => $assertion]))->assertStatus(401);
        $this->assertSame(1, $fake->chamadas, 'replay nao pode emitir segundo token');
    }

    public function test_vinculo_invalido_401_e_emissor_indisponivel_503(): void
    {
        $this->app->instance(EmissorTokenSso::class, new class implements EmissorTokenSso {
            public function emitir(array $claims): array { throw new SsoVinculoInvalidoException('usuario_inativo'); }
        });
        $this->enviar(json_encode(['assertion' => $this->jwt(['jti' => 'f0000000-0000-4000-8000-000000000002']) ]))->assertStatus(401);

        $this->app->instance(EmissorTokenSso::class, new class implements EmissorTokenSso {
            public function emitir(array $claims): array { throw new SsoIndisponivelException(); }
        });
        $this->enviar(json_encode(['assertion' => $this->jwt(['jti' => 'f0000000-0000-4000-8000-000000000003']) ]))->assertStatus(503);
    }

    public function test_rate_limit_pre_ip_429_com_retry_after(): void
    {
        config(['expedicao.sso.rate.pre_ip' => 2]);
        $this->enviar('{}')->assertStatus(422);
        $this->enviar('{}')->assertStatus(422);
        $r = $this->enviar('{}');
        $r->assertStatus(429)->assertHeader('Cache-Control', 'no-store, private');
        $this->assertGreaterThan(0, (int) $r->headers->get('Retry-After'));
    }
}
