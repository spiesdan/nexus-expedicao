<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// Tracker de cliente: GET /v1/expedicao/orders/{id}/tracker.
// Guarda própria fail-closed (não usa fleetbase.api, que recusa PAT de
// cliente via GatePersonalAccessToken): só Bearer Sanctum PAT de Contact
// customer; escopo por company/posse; 404 uniforme; resposta sanitizada com
// numero; rate limit por hash do token + IP + global; sem logar token/PII.

namespace App\Http\Controllers\Expedicao\Tracker;

use App\Support\Expedicao\Sso\CacheCompartilhado;
use App\Support\Expedicao\Tracker\PedidoTrackerContrato;
use Fleetbase\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PedidoTrackerController extends Controller
{
    private const HEADERS = [
        'Cache-Control'          => 'no-store',
        'X-Content-Type-Options' => 'nosniff',
        'Referrer-Policy'        => 'no-referrer',
    ];

    public function show(Request $request, string $id, PedidoTrackerContrato $servico): JsonResponse
    {
        try {
            CacheCompartilhado::exigirDisponivel();
        } catch (\Throwable) {
            return $this->erro('Rastreamento indisponível.', 503);
        }

        $bearer = $request->bearerToken();
        if (!is_string($bearer) || $bearer === '') {
            return $this->erro('Credencial inválida.', 401);
        }

        $rate = (array) config('expedicao.tracker.rate', []);
        $janela = max(1, (int) ($rate['window'] ?? 60));
        $ip = (string) ($request->ip() ?? 'desconhecido');
        try {
            foreach ([
                ['tracker:tok:' . CacheCompartilhado::hashCurto($bearer, 32), (int) ($rate['token'] ?? 240)],
                ['tracker:ip:' . CacheCompartilhado::hashCurto($ip), (int) ($rate['ip'] ?? 600)],
                ['tracker:global', (int) ($rate['global'] ?? 2000)],
            ] as [$chave, $maximo]) {
                $espera = CacheCompartilhado::permitir($chave, $maximo, $janela);
                if ($espera !== null) {
                    return response()->json(['error' => 'Muitas requisições.'], 429, self::HEADERS + [
                        'Retry-After' => (string) max(1, $espera),
                    ]);
                }
            }
        } catch (\Throwable) {
            return $this->erro('Rastreamento indisponível.', 503);
        }

        try {
            $resultado = $servico->consultar($bearer, $id);
        } catch (\Throwable) {
            return $this->erro('Rastreamento indisponível.', 503);
        }
        $status = (int) ($resultado['status'] ?? 503);
        $corpo = is_array($resultado['corpo'] ?? null) ? $resultado['corpo'] : ['error' => 'Rastreamento indisponível.'];
        if (!in_array($status, [200, 401, 404, 503], true)) {
            $status = 503;
            $corpo = ['error' => 'Rastreamento indisponível.'];
        }

        return response()->json($corpo, $status, self::HEADERS);
    }

    private function erro(string $mensagem, int $status): JsonResponse
    {
        return response()->json(['error' => $mensagem], $status, self::HEADERS);
    }
}
