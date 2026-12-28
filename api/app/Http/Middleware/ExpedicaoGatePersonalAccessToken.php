<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// SEG-ZONA-01: substitui Fleetbase\Http\Middleware\GatePersonalAccessToken
// nos grupos fleetbase.api / fleetbase.api-or-platform. O PAT nexus-sso já
// validado pelo RestrictNexusSsoToken (identidade/company/membership ativos +
// allowlist de método+rota) segue direto; qualquer outro PAT pessoa continua
// passando pelo gate upstream sem alteração. Nenhum papel é persistido.

namespace App\Http\Middleware;

use Closure;
use Fleetbase\Http\Middleware\GatePersonalAccessToken;
use Illuminate\Http\Request;

class ExpedicaoGatePersonalAccessToken
{
    public function handle(Request $request, Closure $next)
    {
        if ($request->attributes->get('expedicao.sso.validada') === true) {
            return $next($request);
        }

        return app(GatePersonalAccessToken::class)->handle($request, $next);
    }
}
