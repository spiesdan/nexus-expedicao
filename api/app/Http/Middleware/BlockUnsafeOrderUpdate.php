<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// ADV-GATE-09: bloqueia PATCH/PUT /v1/orders/{id} com campos de gate/versão/
// status antes de qualquer controller (inclusive o PUT upstream do vendor);
// o fluxo autorizado é POST /v1/orders/{id}/publish|dispatch com gate C-08.

namespace App\Http\Middleware;

use App\Support\Expedicao\G2\AtualizacaoDePedidoProibida;
use Closure;
use Illuminate\Http\Request;

class BlockUnsafeOrderUpdate
{
    public function handle(Request $request, Closure $next)
    {
        $metodo = strtoupper($request->getMethod());
        if (!in_array($metodo, ['PATCH', 'PUT'], true)) {
            return $next($request);
        }

        $caminho = '/' . ltrim($request->path(), '/');
        if (preg_match('#^/v1/orders/[^/]+$#', $caminho) !== 1) {
            return $next($request);
        }

        $corpo = $request->isJson()
            ? (array) ($request->json()->all() ?? [])
            : $request->all();
        $presentes = AtualizacaoDePedidoProibida::presentes($corpo);
        if ($presentes !== []) {
            return AtualizacaoDePedidoProibida::resposta($presentes);
        }

        return $next($request);
    }
}
