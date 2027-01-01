<?php

namespace Tests\Feature;

use App\Http\Middleware\ExpedicaoLogApiRequests;
use App\Models\Expedicao\P4208\AuditoriaRastreio;
use App\Support\Expedicao\P4208\InternoAuth;
use Fleetbase\Http\Middleware\EnsureFleetbaseConfigured;
use Fleetbase\Jobs\LogApiRequest;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Cache;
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
        config(['expedicao_p4208.bff.secret' => str_repeat('s', 40)]);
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
        // C-01: /int/v1/* fora do CORS (interno BFF->zona, HMAC/deny no edge).
        $this->assertNotContains('int/v1/*', (array) config('cors.paths'));
        $this->assertNotContains('*', (array) config('cors.allowed_origins'));
    }

    public function test_c06_token_e_pin_nunca_vao_para_log_de_api(): void
    {
        Bus::fake();
        $token = 'TOKEN-SINTETICO-C06-'.bin2hex(random_bytes(4));
        $pin = '654321';
        Route::middleware([StartSession::class, ExpedicaoLogApiRequests::class])->group(function () use ($token) {
            Route::post('/v1/expedicao/rastreio/log-teste', function (Request $request) use ($token) {
                $request->attributes->set('request_start_time', microtime(true));

                return response()->json(['data' => ['token' => $token, 'url' => 'https://x.test/?token='.$token]], 201);
            });
            Route::post('/int/v1/expedicao/rastreio/publico/log-teste', function (Request $request) {
                $request->attributes->set('request_start_time', microtime(true));

                return response()->json(['data' => ['status' => 'em_rota']]);
            });
        });

        $r1 = $this->withSession(['company' => '0a000000-0000-4000-8000-000000000001'])->call(
            'POST',
            '/v1/expedicao/rastreio/log-teste',
            [],
            [],
            [],
            ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', 'HTTP_X_EXPEDICAO_P4208' => 'CABECALHO-NAO-LOGAR'],
            json_encode(['exigir_pin' => true, 'pin' => $pin])
        );
        $r1->assertStatus(201);
        $r2 = $this->call(
            'POST',
            '/int/v1/expedicao/rastreio/publico/log-teste',
            [],
            [],
            [],
            ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', 'HTTP_X_EXPEDICAO_P4208' => 'CABECALHO-NAO-LOGAR'],
            json_encode(['numero' => 'PED-1', 'token' => $token, 'pin' => $pin])
        );
        $r2->assertOk();

        $jobs = Bus::dispatched(LogApiRequest::class)->values();
        // A rota interna /int/v1/* é ignorada pelo log de API (Http::isInternalRequest);
        // a escrita 201 /v1/expedicao/* é logada com corpo/query/headers/response zerados.
        $this->assertCount(1, $jobs, 'rota interna não gera log; escrita 201 gera um log seguro');
        foreach ($jobs as $job) {
            $payload = $job->payload;
            $this->assertStringNotContainsString('int/v1', (string) ($payload['path'] ?? ''));
            $this->assertSame([], $payload['request_body']);
            $this->assertSame('{}', $payload['request_raw_body']);
            $this->assertSame([], $payload['query_params']);
            $this->assertSame([], $payload['request_headers']);
            $this->assertSame([], $payload['response_body']);
            $this->assertSame('', $payload['response_raw_body']);
            $serializado = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '';
            foreach ([$token, $pin, 'CABECALHO-NAO-LOGAR'] as $proibido) {
                $this->assertStringNotContainsString($proibido, $serializado, "log P4208 vazou {$proibido}");
            }
        }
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

    private function chamarInternoAssinado(string $uri, string $corpo, string $contentType = 'application/json', ?string $secret = null, ?int $timestamp = null): \Illuminate\Testing\TestResponse
    {
        $secret ??= str_repeat('s', 40);
        $ts = $timestamp ?? time();
        $server = [
            'CONTENT_TYPE' => $contentType,
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_X_EXPEDICAO_P4208' => InternoAuth::headerValue($secret, 'POST', $uri, $corpo, $ts),
        ];

        return $this->call('POST', $uri, [], [], [], $server, $corpo);
    }

    public function test_rotas_publicas_internas_exigem_hmac_fail_closed(): void
    {
        $uri = '/int/v1/expedicao/rastreio/publico/consultar';
        $corpo = '{"numero":"PED-1","token":"x"}';

        // Sem header, header malformado, assinatura errada ou timestamp expirado: mesmo 401 uniforme.
        $casos = [
            ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
            ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', 'HTTP_X_EXPEDICAO_P4208' => 'lixo'],
            ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', 'HTTP_X_EXPEDICAO_P4208' => InternoAuth::headerValue(str_repeat('x', 40), 'POST', $uri, $corpo, time())],
            ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', 'HTTP_X_EXPEDICAO_P4208' => InternoAuth::headerValue(str_repeat('s', 40), 'POST', $uri, $corpo, time() - 3600)],
        ];
        $respostas = [];
        foreach ($casos as $server) {
            $r = $this->call('POST', $uri, [], [], [], $server, $corpo);
            $r->assertStatus(401);
            $this->assertSame(['error' => 'Não autorizado.', 'codigo' => 'nao_autorizado'], $r->json());
            $this->assertSame('no-store, private', $r->headers->get('Cache-Control'));
            $respostas[] = $r->getContent();
        }
        $this->assertCount(1, array_unique($respostas), '401 deve ser uniforme');

        // Assinatura de outro corpo não vale para este corpo.
        $r = $this->call('POST', $uri, [], [], [], [
            'CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json',
            'HTTP_X_EXPEDICAO_P4208' => InternoAuth::headerValue(str_repeat('s', 40), 'POST', $uri, '{"numero":"PED-2","token":"y"}', time()),
        ], $corpo);
        $r->assertStatus(401);

        // Nonce repetido (replay) com assinatura válida -> 401 genérico sem chegar ao corpo.
        Cache::flush();
        $headerReplay = InternoAuth::headerValue(str_repeat('s', 40), 'POST', $uri, $corpo, time(), 'nonce-replay-sintetico-01');
        $serverReplay = ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', 'HTTP_X_EXPEDICAO_P4208' => $headerReplay];
        $primeira = $this->call('POST', $uri, [], [], [], $serverReplay, $corpo);
        $primeira->assertStatus(422)->assertJsonPath('codigo', 'payload_invalido');
        $segunda = $this->call('POST', $uri, [], [], [], $serverReplay, $corpo);
        $segunda->assertStatus(401);
        $this->assertSame(['error' => 'Não autorizado.', 'codigo' => 'nao_autorizado'], $segunda->json());
        // Nonce curto (<16 chars) é malformado -> 401.
        $curto = $this->call('POST', $uri, [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', 'HTTP_X_EXPEDICAO_P4208' => InternoAuth::headerValue(str_repeat('s', 40), 'POST', $uri, $corpo, time(), 'curto')], $corpo);
        $curto->assertStatus(401);

        // Sem secret configurado: 503 fail-closed (nunca libera).
        config(['expedicao_p4208.bff.secret' => '', 'expedicao_p4208.bff.secret_previous' => '']);
        $r = $this->chamarInternoAssinado($uri, $corpo);
        $r->assertStatus(503);
        $this->assertSame('indisponivel', $r->json('codigo'));
    }

    public function test_rotas_publicas_internas_falham_fechado_no_contrato_json(): void
    {
        foreach (['/int/v1/expedicao/rastreio/publico/consultar', '/int/v1/expedicao/rastreio/publico/verificar-pin'] as $uri) {
            $r = $this->chamarInternoAssinado($uri, '{}', 'text/plain');
            $r->assertStatus(415);
            $this->assertSame('content_type_invalido', $r->json('codigo'));
            $this->assertSame('no-store, private', $r->headers->get('Cache-Control'));
            $this->assertSame('no-referrer', $r->headers->get('Referrer-Policy'));

            $r = $this->chamarInternoAssinado($uri, '{nao-json');
            $r->assertStatus(400);
            $this->assertSame('json_invalido', $r->json('codigo'));

            $r = $this->chamarInternoAssinado($uri, '[]');
            $r->assertStatus(422);
            $this->assertSame('payload_invalido', $r->json('codigo'));

            $r = $this->chamarInternoAssinado($uri, '{"campo_extra":1}');
            $r->assertStatus(422);
            $this->assertArrayHasKey('erros', (array) $r->json());

            $grande = (string) json_encode(['numero' => 'PED-1', 'token' => str_repeat('a', 6000)]);
            $r = $this->chamarInternoAssinado($uri, $grande);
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
