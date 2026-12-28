<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// Uniformidade G2 (ADV-API/DRV/REP): respostas de /v1/* autenticadas por
// API key não podem variar por Set-Cookie de sessão rotativo. O estado de
// sessão Laravel continua servo só à requisição (auth/company); o cookie é
// removido da resposta em qualquer /v1/* (inclusive 401/403/404).

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class StripApiSessionCookie
{
    public function handle(Request $request, Closure $next)
    {
        $response = $next($request);

        $caminho = '/' . ltrim($request->path(), '/');
        if (str_starts_with($caminho, '/v1/')) {
            $response->headers->remove('Set-Cookie');
        }

        return $response;
    }
}
