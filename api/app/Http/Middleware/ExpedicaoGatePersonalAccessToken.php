<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// SEG-ZONA-01: substitui Fleetbase\Http\Middleware\GatePersonalAccessToken
// nos grupos fleetbase.api / fleetbase.api-or-platform. O PAT nexus-sso já
// validado pelo RestrictNexusSsoToken (identidade/company/membership ativos +
// allowlist de método+rota) segue direto; qualquer outro PAT pessoa continua
// passando pelo gate upstream sem alteração. Nenhum papel é persistido.

namespace App\Http\Middleware;

use App\Http\Controllers\Expedicao\G2\OrdersG2Controller;
use Closure;
use Fleetbase\Http\Middleware\GatePersonalAccessToken;
use Fleetbase\Models\User;
use Fleetbase\Support\Auth;
use Illuminate\Http\Request;

class ExpedicaoGatePersonalAccessToken
{
    public function handle(Request $request, Closure $next)
    {
        if ($request->attributes->get('expedicao.sso.validada') === true) {
            return $next($request);
        }

        // Z1: PAT de cliente (type=customer) em GET /v1/orders/{id} chega ao
        // controller G2, que resolve o vínculo na company da sessão e devolve
        // 404 uniforme fora do próprio escopo. Motorista já passa pelo gate
        // upstream (keepsOrganizationReach) e é escopado pelo controller. Os
        // demais PAT e rotas seguem a decisão intacta do gate upstream.
        if (self::leituraPessoalDePedido($request) && self::tokenPessoalDeCliente($request)) {
            return $next($request);
        }

        return app(GatePersonalAccessToken::class)->handle($request, $next);
    }

    protected static function leituraPessoalDePedido(Request $request): bool
    {
        if (strtoupper($request->getMethod()) !== 'GET') {
            return false;
        }
        $route = $request->route();
        if (!$route) {
            return false;
        }
        $action = ltrim((string) $route->getActionName(), '\\');

        return $action === OrdersG2Controller::class . '@show'
            || str_ends_with($action, '\\OrdersG2Controller@show');
    }

    protected static function tokenPessoalDeCliente(Request $request): bool
    {
        $tokenable = Auth::personalAccessToken($request)?->tokenable;

        return $tokenable instanceof User
            && (string) $tokenable->getType() === 'customer'
            && (string) $tokenable->status === 'active'
            && $tokenable->deleted_at === null;
    }
}
