<?php

/*
|--------------------------------------------------------------------------
| Rotas SSO A-03b e tracker de cliente (zona v0.1.7)
|--------------------------------------------------------------------------
|
| Modificado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md):
| - POST /int/v1/expedicao/sso/exchange: rota interna (rede internal, só BFF)
|   que troca asserção JWT curta Nexus por token curto Sanctum de usuário
|   Fleetbase (TTL 900..1800 s). Contrato em docs/EXPEDICAO-SSO-EXCHANGE.md.
| - GET /v1/expedicao/orders/{id}/tracker: leitura sanitizada escopada a PAT
|   Sanctum de Contact customer (decisão TL 50fc1cbe; regra Segurança §2.1),
|   fora do grupo fleetbase.api (que recusaria PAT de cliente).
|
*/

use App\Http\Controllers\Expedicao\Sso\SsoExchangeController;
use App\Http\Controllers\Expedicao\Tracker\PedidoTrackerController;
use Illuminate\Support\Facades\Route;

Route::post('/int/v1/expedicao/sso/exchange', [SsoExchangeController::class, 'exchange']);
Route::get('/v1/expedicao/orders/{id}/tracker', [PedidoTrackerController::class, 'show']);
