<?php

// Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
// C-08: middleware global fail-closed para rotas de publicação/despacho/transição.

namespace App\Http\Middleware;

use App\Support\GateVerifier;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class EnforcePublicationGate
{
    /**
     * @param  Closure(Request): mixed  $next
     */
    public function handle(Request $request, Closure $next)
    {
        if (!self::isProtected($request)) {
            return $next($request);
        }

        $result = GateVerifier::verify($request);
        if (!$result['ok']) {
            return response()->json($result['body'], $result['status'], [
                'Cache-Control' => 'no-store',
                'X-Content-Type-Options' => 'nosniff',
            ]);
        }

        return $next($request);
    }

    public static function isProtected(Request $request): bool
    {
        if (in_array(strtoupper($request->method()), ['GET', 'HEAD', 'OPTIONS'], true)) {
            return false;
        }

        $path = ltrim($request->path(), '/');
        foreach ((array) config('expedicao.gate.protected_routes', []) as $pattern) {
            $pattern = ltrim(trim((string) $pattern), '/');
            if ($pattern !== '' && Str::is($pattern, $path)) {
                return true;
            }
        }

        return false;
    }
}
