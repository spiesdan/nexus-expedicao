<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// ADV-API-20: GET /v1/orders?sort=... não pode chegar ao orderBy do Laravel
// com texto arbitrário (id;DROP TABLE ... → 500). Aceita só chaves simples
// (coluna[.coluna], -coluna, coluna:asc|desc, latest/oldest/distance); o resto
// responde 422 uniforme no-store.

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class ValidateOrderListSort
{
    private const SORT_RE = '/^(?:latest|oldest|distance|-?[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)?(?::(?:asc|desc))?)$/i';

    public function handle(Request $request, Closure $next)
    {
        if (strtoupper($request->getMethod()) !== 'GET') {
            return $next($request);
        }
        $caminho = '/' . ltrim($request->path(), '/');
        if ($caminho !== '/v1/orders') {
            return $next($request);
        }

        $bruto = $request->query('sort');
        if ($bruto === null || $bruto === '') {
            return $next($request);
        }

        $itens = is_array($bruto) ? $bruto : explode(',', (string) $bruto);
        foreach ($itens as $item) {
            if (!is_string($item) || preg_match(self::SORT_RE, trim($item)) !== 1) {
                return response()->json(
                    ['error' => 'Parâmetro sort inválido.'],
                    422,
                    [
                        'Cache-Control' => 'no-store',
                        'X-Content-Type-Options' => 'nosniff',
                    ]
                );
            }
        }

        return $next($request);
    }
}
