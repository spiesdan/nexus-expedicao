<?php

/*
|--------------------------------------------------------------------------
| Rotas G2 de compatibilidade pública (/v1) e requisitoRota
|--------------------------------------------------------------------------
|
| Modificado pela Expedição Nexus em 2026-12-27 (P4/P7 144/144):
| - 10 rotas de zona do contrato que não tinham handler no /v1 público
|   (PATCH /v1/orders/{id}, POST /v1/orders/bulk|import|export,
|   POST /v1/orders/{id}/for-assign|clone, POST /v1/oauth/token,
|   ALL /api-or-platform/*, GET /v1/reports/{id}, POST /v1/reports/export);
| - 3 chaves requisitoRota que não existiam no /v1
|   (GET /v1/proofs/{id}, GET /v1/positions/{id}, GET /v1/documents/{id}).
|
| Os pacotes fleetbase/core-api e fleetbase/fleetops-api são submódulos
| upstream fixados por commit em api/composer.lock; as rotas vivem no app
| (api/app/Http/Controllers/Expedicao/G2) e respeitam a mesma autenticação e
| o mesmo escopo por company do /v1 público. Ver MODIFICATIONS.md.
|
*/

use App\Http\Controllers\Expedicao\G2\OAuthG2Controller;
use App\Http\Controllers\Expedicao\G2\OrdersG2Controller;
use App\Http\Controllers\Expedicao\G2\PlatformG2Controller;
use App\Http\Controllers\Expedicao\G2\RecursosG2Controller;
use App\Http\Controllers\Expedicao\G2\ReportsG2Controller;
use Fleetbase\FleetOps\Http\Middleware\TransformLocationMiddleware;
use Illuminate\Support\Facades\Route;

Route::middleware(['fleetbase.api', TransformLocationMiddleware::class])->group(function () {
    // A1: GET /v1/orders/{id} resolve uuid/public_id/internal_id escopado à company.
    Route::get('/v1/orders/{id}', [OrdersG2Controller::class, 'show']);
    Route::patch('/v1/orders/{id}', [OrdersG2Controller::class, 'update']);
    // ADV-API-12 (proposta de mapeamento): DELETE escopado à company, 404 uniforme.
    Route::delete('/v1/orders/{id}', [OrdersG2Controller::class, 'destroy']);
    Route::post('/v1/orders/bulk', [OrdersG2Controller::class, 'bulk']);
    Route::post('/v1/orders/import', [OrdersG2Controller::class, 'importOrders']);
    Route::post('/v1/orders/export', [OrdersG2Controller::class, 'exportOrders']);
    Route::post('/v1/orders/{id}/for-assign', [OrdersG2Controller::class, 'forAssign']);
    Route::post('/v1/orders/{id}/clone', [OrdersG2Controller::class, 'cloneOrder']);
});

Route::middleware(['fleetbase.api'])->group(function () {
    Route::get('/v1/reports/{id}', [ReportsG2Controller::class, 'find']);
    Route::post('/v1/reports/export', [ReportsG2Controller::class, 'export']);
    Route::get('/v1/proofs/{id}', [RecursosG2Controller::class, 'proof']);
    Route::get('/v1/positions/{id}', [RecursosG2Controller::class, 'position']);
    Route::get('/v1/documents/{id}', [RecursosG2Controller::class, 'document']);
});

// Fail-closed: /v1/oauth/token não é provedor OAuth (o provedor legado na raiz
// fica atrás de config('oauth-server.enabled') e das regras C-02/C-06).
Route::post('/v1/oauth/token', [OAuthG2Controller::class, 'token']);

// Fail-closed: qualquer método/subcaminho de /api-or-platform responde 404,
// sem expor token de plataforma nem alcançar controller interno.
Route::any('/api-or-platform/{any?}', [PlatformG2Controller::class, 'deny'])->where('any', '.*');
