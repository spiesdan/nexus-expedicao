<?php

/*
|--------------------------------------------------------------------------
| Rotas P4.2-08 — rastreio/portal (Live Operations + tracking público)
|--------------------------------------------------------------------------
|
| Adicionado pela Expedição Nexus em 2026-12-31 (ver MODIFICATIONS.md).
| Console: /v1/expedicao/rastreio/* no grupo fleetbase.api (API key da
| organização; company_uuid de session('company'); token pessoal 403). Flag
| p4_2_08_rastreio=false (default) responde 404 modulo_desativado.
| Público: /int/v1/expedicao/rastreio/publico/* (rede interna, BFF->zona; sem
| CORS). Contrato em docs/EXPEDICAO-P4-2-08-RASTREIO-PORTAL.md.
|
*/

use App\Http\Controllers\Expedicao\P4208\PublicoController;
use App\Http\Controllers\Expedicao\P4208\RastreioController;
use Illuminate\Support\Facades\Route;

Route::middleware(['fleetbase.api'])->group(function () {
    Route::get('/v1/expedicao/rastreio/live', [RastreioController::class, 'live']);
    Route::get('/v1/expedicao/rastreio/live/{pedido}/posicoes', [RastreioController::class, 'posicoes'])
        ->where('pedido', '[A-Za-z0-9._-]+');
    Route::post('/v1/expedicao/rastreio/pedidos/{pedido}/links', [RastreioController::class, 'criarLink'])
        ->where('pedido', '[A-Za-z0-9._-]+');
    Route::get('/v1/expedicao/rastreio/links', [RastreioController::class, 'listarLinks']);
    Route::delete('/v1/expedicao/rastreio/links/{id}', [RastreioController::class, 'revogarLink'])
        ->where('id', '[0-9a-fA-F-]+');
    Route::get('/v1/expedicao/rastreio/auditoria', [RastreioController::class, 'auditoria']);
});

Route::post('/int/v1/expedicao/rastreio/publico/consultar', [PublicoController::class, 'consultar']);
Route::post('/int/v1/expedicao/rastreio/publico/verificar-pin', [PublicoController::class, 'verificarPin']);
