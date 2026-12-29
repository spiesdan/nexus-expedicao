<?php

namespace Tests\Feature;

use App\Http\Middleware\ExpedicaoLogApiRequests;
use Fleetbase\Http\Middleware\LogApiRequests as UpstreamLogApiRequests;
use Fleetbase\Jobs\LogApiRequest;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Route;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Tests\TestCase;

/**
 * ADV-API-11 (rodada v1.19/b8″): POST /v1/orders/export retorna CSV via
 * BinaryFileResponse do Excel::download. O middleware de log upstream chamava
 * $response->content() (inexistente em BinaryFileResponse/StreamedResponse) e
 * derrubava a resposta com Error fatal -> 500 depois de gerar o arquivo.
 *
 * O wrapper da app troca o middleware nos grupos fleetbase.api /
 * fleetbase.api-or-platform: log recebe status/headers sem capturar corpo
 * binário; JSON (ex.: 422 de export inválido) segue logando normalmente.
 */
class ExpedicaoLogApiBinaryResponseTest extends TestCase
{
    public function test_grupos_da_api_usam_wrapper_de_log(): void
    {
        $grupos = app('router')->getMiddlewareGroups();
        foreach (['fleetbase.api', 'fleetbase.api-or-platform'] as $nome) {
            $this->assertArrayHasKey($nome, $grupos, "grupo {$nome} ausente");
            $this->assertContains(ExpedicaoLogApiRequests::class, $grupos[$nome], "wrapper ausente em {$nome}");
            $this->assertNotContains(UpstreamLogApiRequests::class, $grupos[$nome], "middleware upstream direto ainda em {$nome}");
        }
    }

    public function test_export_binario_200_csv_passa_pelo_log_sem_capturar_corpo(): void
    {
        Bus::fake();

        $dir = sys_get_temp_dir() . '/exp-csv-' . bin2hex(random_bytes(6));
        $this->assertTrue(mkdir($dir, 0700, true));
        $csv = $dir . '/orders.csv';
        file_put_contents($csv, "uuid,status\npedido-sintetico,publicado\n");

        try {
            Route::middleware([StartSession::class, ExpedicaoLogApiRequests::class])
                ->post('/__expedicao-teste/export', function (Request $request) use ($csv) {
                    $request->attributes->set('request_start_time', microtime(true));

                    return new BinaryFileResponse(
                        $csv,
                        200,
                        ['Content-Type' => 'text/csv; charset=UTF-8']
                    );
                });

            $resposta = $this->withSession(['company' => '0a000000-0000-4000-8000-000000000001'])
                ->call(
                    'POST',
                    '/__expedicao-teste/export',
                    [],
                    [],
                    [],
                    ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
                    '{}'
                );

            $resposta->assertStatus(200);
            $this->assertStringContainsString('text/csv', (string) $resposta->headers->get('content-type'));
            $this->assertInstanceOf(BinaryFileResponse::class, $resposta->baseResponse);
            $this->assertSame($csv, $resposta->baseResponse->getFile()->getPathname());
            $this->assertSame(
                "uuid,status\npedido-sintetico,publicado\n",
                file_get_contents($csv)
            );

            Bus::assertDispatched(LogApiRequest::class, function (LogApiRequest $job) {
                $payload = $job->payload;
                $corpo = json_encode($payload['response_body'] ?? null) ?: '';
                $raw = (string) ($payload['response_raw_body'] ?? '');

                return ($payload['status_code'] ?? null) === 200
                    && !str_contains($corpo, 'pedido-sintetico')
                    && !str_contains($raw, 'pedido-sintetico');
            });
        } finally {
            @unlink($csv);
            @rmdir($dir);
        }
    }

    public function test_erro_json_422_continua_logando_corpo_normal(): void
    {
        Bus::fake();

        Route::middleware([StartSession::class, ExpedicaoLogApiRequests::class])
            ->post('/__expedicao-teste/export-invalido', function (Request $request) {
                $request->attributes->set('request_start_time', microtime(true));

                return response()->json(['error' => 'Invalid export format.'], 422);
            });

        $resposta = $this->withSession(['company' => '0a000000-0000-4000-8000-000000000001'])
            ->call(
                'POST',
                '/__expedicao-teste/export-invalido',
                [],
                [],
                [],
                ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
                json_encode(['format' => 'pdf'])
            );

        $resposta->assertStatus(422);

        Bus::assertDispatched(LogApiRequest::class, function (LogApiRequest $job) {
            $corpo = (array) ($job->payload['response_body'] ?? []);

            return ($job->payload['status_code'] ?? null) === 422
                && ($corpo['error'] ?? null) === 'Invalid export format.';
        });
    }
}
