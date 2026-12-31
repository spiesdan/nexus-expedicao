<?php

namespace Tests\Feature;

use App\Http\Middleware\ExpedicaoLogApiRequests;
use Fleetbase\Http\Middleware\EnsureFleetbaseConfigured;
use Fleetbase\Jobs\LogApiRequest;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * P4.2-09 / SEG-01: escritas do módulo (/v1/expedicao/* em POST/PUT/PATCH/
 * DELETE) nunca persistem corpo/query/headers da requisição nem corpo da
 * resposta em api_request_logs — em nenhum status (200, 400, 415, 422) — mesmo
 * quando o cliente manda segredos com nomes que o CredentialRedactor upstream
 * não conhece (google_maps_secret, senha_smtp, tiles_url com token na query).
 * Escritas fora do módulo seguem o log upstream normal.
 */
class ExpedicaoP4209LogSeguroTest extends TestCase
{
    private const EMPRESA_A = '0a000000-0000-4000-8000-000000000001';

    protected function setUp(): void
    {
        parent::setUp();
        if (class_exists(EnsureFleetbaseConfigured::class)) {
            $propriedade = new \ReflectionProperty(EnsureFleetbaseConfigured::class, 'configured');
            $propriedade->setAccessible(true);
            $propriedade->setValue(null, true);
        }
        Bus::fake();
    }

    private function rotasDeTeste(): void
    {
        // POST não colide com as rotas reais (PUT) e exercita o mesmo wrapper
        // que o grupo fleetbase.api usa em produção.
        Route::middleware([StartSession::class, ExpedicaoLogApiRequests::class])->group(function () {
            Route::post('/v1/expedicao/settings/{categoria}', function (Request $request) {
                $request->attributes->set('request_start_time', microtime(true));
                $status = (int) $request->query('status', 200);

                if ($status === 200) {
                    return response()->json(['data' => ['ok' => true]]);
                }

                return response()->json([
                    'error'  => 'Configuração inválida.',
                    'codigo' => 'configuracao_invalida',
                    'erros'  => ['google_maps_secret' => 'Chave desconhecida no catálogo fechado.'],
                ], $status);
            });

            Route::post('/v1/expedicao/flags/{flag}', function (Request $request) {
                $request->attributes->set('request_start_time', microtime(true));
                $status = (int) $request->query('status', 200);
                if ($status !== 200) {
                    return response()->json([
                        'error'  => 'Configuração inválida.',
                        'codigo' => 'configuracao_invalida',
                        'erros'  => ['google_maps_secret' => 'Chave desconhecida no catálogo fechado.'],
                    ], $status);
                }

                return response()->json(['data' => ['flag' => $request->route('flag')]]);
            });

            Route::post('/__expedicao-teste/normal', function (Request $request) {
                $request->attributes->set('request_start_time', microtime(true));

                return response()->json(['ok' => true]);
            });
        });
    }

    /** @return array<int, array{0: string, 1: int, 2: string}> */
    public static function casosDeEscritaP4209(): array
    {
        return [
            '200 settings com segredo no corpo'      => ['/v1/expedicao/settings/provedores', 200, 'application/json'],
            '422 settings com segredo no corpo'      => ['/v1/expedicao/settings/provedores?status=422', 422, 'application/json'],
            '400 settings com json invalido'         => ['/v1/expedicao/settings/provedores?status=400', 400, 'application/json'],
            '415 settings com content-type errado'   => ['/v1/expedicao/settings/provedores?status=415', 415, 'text/plain'],
            '200 flags com segredo no corpo'         => ['/v1/expedicao/flags/p4_2_09_relatorios_settings', 200, 'application/json'],
            '422 flags com segredo no corpo'         => ['/v1/expedicao/flags/p4_2_09_relatorios_settings?status=422', 422, 'application/json'],
        ];
    }

    /**
     * @dataProvider casosDeEscritaP4209
     */
    public function test_escrita_p4209_nao_persiste_corpo_nem_query_com_segredo(string $uri, int $esperado, string $contentType): void
    {
        $this->rotasDeTeste();

        $segredoCorpo = 'SEGREDO-SINTETICO-CORPO-'.bin2hex(random_bytes(4));
        $segredoQuery = 'SEGREDO-SINTETICO-QUERY-'.bin2hex(random_bytes(4));
        $segredoUrl = 'SENHA-URL-SINTETICA-'.bin2hex(random_bytes(4));
        $separador = str_contains($uri, '?') ? '&' : '?';
        $uriComQuery = $uri.$separador.'senha='.$segredoQuery.'&status='.($esperado === 200 && !str_contains($uri, 'status=') ? 200 : ($esperado));

        $corpo = $contentType === 'text/plain'
            ? 'campo='.$segredoCorpo
            : json_encode([
                'google_maps_secret' => $segredoCorpo,
                'senha_smtp'         => $segredoCorpo,
                'tiles_url'          => 'https://usuario:'.$segredoUrl.'@tiles.exemplo.test/x?token='.$segredoCorpo,
            ], JSON_THROW_ON_ERROR);

        $resposta = $this->withSession(['company' => self::EMPRESA_A])
            ->call('POST', $uriComQuery, [], [], [], ['CONTENT_TYPE' => $contentType, 'HTTP_ACCEPT' => 'application/json', 'HTTP_X_MEU_CABECALHO' => 'CABECALHO-TESTE'], $corpo);

        $resposta->assertStatus($esperado);

        $jobs = Bus::dispatched(LogApiRequest::class)->values();
        $this->assertCount(1, $jobs, 'toda escrita P4209 deve continuar gerando exatamente um log');
        /** @var LogApiRequest $job */
        $job = $jobs->last();
        $payload = $job->payload;

        $this->assertSame($esperado, $payload['status_code']);
        $this->assertSame('POST', $payload['method']);
        $this->assertSame(self::EMPRESA_A, $payload['company_uuid']);
        $this->assertStringContainsString('v1/expedicao/', (string) $payload['path']);

        // Corpo/query/headers da requisição e corpo da resposta nunca vão ao log.
        $this->assertSame([], $payload['request_body']);
        $this->assertSame('{}', $payload['request_raw_body']);
        $this->assertSame([], $payload['query_params']);
        $this->assertSame([], $payload['request_headers']);
        $this->assertSame([], $payload['response_body']);
        $this->assertSame('', $payload['response_raw_body']);

        $serializado = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '';
        foreach ([$segredoCorpo, $segredoQuery, $segredoUrl, 'CABECALHO-TESTE', 'google_maps_secret', 'senha_smtp', 'tiles_url'] as $proibido) {
            $this->assertStringNotContainsString($proibido, $serializado, "log P4209 vazou {$proibido}");
        }
    }

    public function test_escrita_fora_do_modulo_segue_o_log_upstream_normal(): void
    {
        $this->rotasDeTeste();

        $resposta = $this->withSession(['company' => self::EMPRESA_A])
            ->call(
                'POST',
                '/__expedicao-teste/normal',
                [],
                [],
                [],
                ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
                json_encode(['foo' => 'bar', 'password' => 'senha-sintetica-nao-vazar'])
            );

        $resposta->assertOk();

        $jobs = Bus::dispatched(LogApiRequest::class)->values();
        $this->assertCount(1, $jobs);
        $payload = $jobs->last()->payload;

        $this->assertSame('bar', $payload['request_body']['foo'] ?? null);
        $this->assertSame('[redacted]', $payload['request_body']['password'] ?? null);
        $this->assertStringNotContainsString('senha-sintetica-nao-vazar', (string) ($payload['request_raw_body'] ?? ''));
    }
}
