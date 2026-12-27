<?php

namespace App\Http\Controllers\Expedicao\G2;

use Fleetbase\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * ALL /api-or-platform/* — fail-closed.
 *
 * Não existe superfície de plataforma no /v1 público da zona; qualquer
 * método/subcaminho responde 404 uniforme, sem token de plataforma e sem
 * tocar banco/controller interno (ADV-AUTH-08).
 */
class PlatformG2Controller extends Controller
{
    public function deny(Request $request, ?string $any = null): JsonResponse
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
