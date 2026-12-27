<?php

namespace App\Http\Controllers\Expedicao\G2;

use Fleetbase\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * POST /v1/oauth/token — fail-closed.
 *
 * O provedor OAuth legado (raiz /oauth/token) fica atrás de
 * config('oauth-server.enabled') e das regras C-02/C-06; este caminho /v1
 * responde 404 uniforme, sem emitir access_token/refresh_token/id_token e
 * sem tocar banco.
 */
class OAuthG2Controller extends Controller
{
    public function token(Request $request): JsonResponse
    {
        return response()->json(
            ['error' => 'Not Found.'],
            404,
            [
                'Cache-Control'          => 'no-store',
                'X-Content-Type-Options' => 'nosniff',
            ]
        );
    }
}
