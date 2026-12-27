<?php

// Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
// C-06: bloqueio fail-closed das rotas de onboarding/join/request-code no app,
// mesmo quando chamadas direto na API interna (sem console/BFF). O ingress já
// responde 404 para tudo fora de /source* e /legal/*; esta é a segunda camada.

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class BlockDisabledOnboarding
{
    /**
     * @param  Closure(Request): mixed  $next
     */
    public function handle(Request $request, Closure $next)
    {
        if (config('expedicao.onboarding.enabled', false)) {
            return $next($request);
        }

        $path = trim($request->path(), '/');
        foreach ((array) config('expedicao.onboarding.blocked_paths', []) as $pattern) {
            $pattern = trim((string) $pattern, '/');
            if ($pattern !== '' && Str::is($pattern, $path)) {
                return response('Not Found', 404, [
                    'Content-Type' => 'text/plain; charset=utf-8',
                    'Cache-Control' => 'no-store',
                    'X-Content-Type-Options' => 'nosniff',
                ]);
            }
        }

        return $next($request);
    }

    public static function pathBlocked(string $path): bool
    {
        if (config('expedicao.onboarding.enabled', false)) {
            return false;
        }

        $path = trim($path, '/');
        foreach ((array) config('expedicao.onboarding.blocked_paths', []) as $pattern) {
            $pattern = trim((string) $pattern, '/');
            if ($pattern !== '' && Str::is($pattern, $path)) {
                return true;
            }
        }

        return false;
    }
}
