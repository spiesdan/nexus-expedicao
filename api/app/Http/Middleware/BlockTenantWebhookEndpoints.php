<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// ADV-WH-07: a gestão de endpoints de webhook da zona NÃO fica exposta à API
// pública /v1 para API key de tenant (nem aceita id fornecido pelo cliente).
// Fecha fail-closed todo /v1/webhook-endpoints(/...): 403 uniforme no-store;
// /int/v1/webhook-endpoints permanece interno (rede internal).

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class BlockTenantWebhookEndpoints
{
    public function handle(Request $request, Closure $next)
    {
        $caminho = trim($request->path(), '/');
        if ($caminho === 'v1/webhook-endpoints' || str_starts_with($caminho, 'v1/webhook-endpoints/')) {
            return response()->json(
                ['error' => 'Forbidden.'],
                403,
                [
                    'Cache-Control' => 'no-store',
                    'X-Content-Type-Options' => 'nosniff',
                ]
            );
        }

        return $next($request);
    }
}
