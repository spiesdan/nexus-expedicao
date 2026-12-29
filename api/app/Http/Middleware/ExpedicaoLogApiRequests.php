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

namespace App\Http\Middleware;

use Fleetbase\Http\Middleware\LogApiRequests as BaseLogApiRequests;
use Illuminate\Http\Response;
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

        parent::logApiRequest($request, $response);
    }
}
