<?php

// Adicionado pela Expedição Nexus em 2026-12-29 (ver MODIFICATIONS.md).
// ADV-API-11: substitui Fleetbase\Http\Middleware\LogApiRequests nos grupos
// fleetbase.api / fleetbase.api-or-platform. O job upstream LogApiRequest
// chama $response->content() no pós-processamento; BinaryFileResponse (usado
// por Excel::download em POST /v1/orders/export) e StreamedResponse não têm
// esse método e geravam Error fatal -> 500 depois de o arquivo ser gerado.
// Aqui o log recebe uma Response vazia equivalente só para extrair status e
// headers, sem capturar o corpo binário/stream; a resposta original segue
// intacta para o cliente. Regra de export e payload de JSON continuam iguais.
//
// P4.2-09 / SEG-01: escritas do módulo (/v1/expedicao/* em método de escrita)
// NUNCA persistem corpo/query/headers da requisição nem corpo da resposta em
// api_request_logs. O job upstream LogApiRequest chama CredentialRedactor, que
// só redige nomes exatos (secret, api_key, token...); campos como
// google_maps_secret, senha_smtp, tiles_url com token na query ou um segredo
// dentro de corpo rejeitado (415/400/422) ficariam em texto claro. Aqui o
// payload é montado pelo mesmo getPayload e então esvaziado antes do dispatch:
// o log guarda método, rota, status, company, credencial, duração e IP, nunca
// os corpos. Escritas fora do módulo seguem o caminho upstream normal.

namespace App\Http\Middleware;

use Fleetbase\Http\Middleware\LogApiRequests as BaseLogApiRequests;
use Fleetbase\Jobs\LogApiRequest;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ExpedicaoLogApiRequests extends BaseLogApiRequests
{
    /**
     * @param \Illuminate\Http\Request                                              $request
     * @param \Illuminate\Http\Response|\Symfony\Component\HttpFoundation\Response $response
     */
    protected function logApiRequest($request, $response): void
    {
        if ($response instanceof BinaryFileResponse || $response instanceof StreamedResponse) {
            // Mesmo princípio de IdempotentRequest::remember: não ler corpo de
            // resposta binária/stream. Copia status e headers para o log; o
            // corpo do log fica vazio e a resposta original não é alterada.
            $response = new Response('', $response->getStatusCode(), $response->headers->all());
        }

        if (!$this->ehRotaExpedicaoSensivel($request)) {
            parent::logApiRequest($request, $response);

            return;
        }

        try {
            $payload = LogApiRequest::getPayload($request, $response);

            // SEG-01: nada do corpo/query/headers vai para o log, em nenhum
            // status (200, 400, 415, 422, ...). Também não guarda o corpo da
            // resposta, que pode refletir nomes de chaves enviados pelo cliente.
            $payload['request_body']      = [];
            $payload['request_raw_body']  = '{}';
            $payload['query_params']      = [];
            $payload['request_headers']   = [];
            $payload['response_body']     = [];
            $payload['response_raw_body'] = '';

            $session = LogApiRequest::getSession();
            if ($this->asyncLogging) {
                Bus::dispatch(new LogApiRequest($payload, $session));
            } else {
                (new LogApiRequest($payload, $session))->handle();
            }
        } catch (\Aws\Sqs\Exception\SqsException $e) {
            Log::error('SQS dispatch failed: ' . $e->getMessage(), ['exception' => $e]);
        } catch (\Exception $e) {
            Log::error('API request logging failed: ' . $e->getMessage(), ['exception' => $e]);
        }
    }

    /**
     * P4.2-09/SEG-01 e P4.2-08/C-06: escritas do módulo (/v1/expedicao/* fora
     * de GET/HEAD/OPTIONS) e qualquer rota interna /int/v1/expedicao/* nunca
     * persistem corpo/query/headers da requisição nem corpo da resposta — o
     * token de POST .../links (201) e PIN/token de /int/v1/.../consultar não
     * podem ir para api_request_logs.
     *
     * @param \Illuminate\Http\Request|\Symfony\Component\HttpFoundation\Request $request
     */
    private function ehRotaExpedicaoSensivel($request): bool
    {
        $caminho = trim((string) $request->path(), '/');
        if (preg_match('#^int/v1/expedicao(/|$)#i', $caminho) === 1) {
            return true;
        }
        // P4.2-04/C-07: TODA a superfície de turnos (inclusive GET com query de
        // filtros/UUIDs) nunca persiste corpo/query/headers/resposta no log.
        if (preg_match('#^v1/expedicao/turnos(/|$)#i', $caminho) === 1) {
            return true;
        }
        $metodo = strtoupper((string) $request->getMethod());
        if (in_array($metodo, ['GET', 'HEAD', 'OPTIONS'], true)) {
            return false;
        }

        return preg_match('#^v1/expedicao(/|$)#i', $caminho) === 1;
    }
}
