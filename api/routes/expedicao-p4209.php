<?php

/*
|--------------------------------------------------------------------------
| Rotas P4.2-09 — settings/flags por organização e relatórios sob demanda
|--------------------------------------------------------------------------
|
| Adicionado pela Expedição Nexus em 2026-12-31 (ver MODIFICATIONS.md).
| Todas exigem API key da organização (grupo fleetbase.api -> session company);
| token pessoal responde 403. company_uuid nunca vem do corpo/query. O módulo
| de relatórios nasce desligado por organização (flag p4_2_09_relatorios_settings
| = false responde 404 uniforme). Contrato em
| docs/EXPEDICAO-P4-2-09-SETTINGS-RELATORIOS.md.
|
*/

use App\Http\Controllers\Expedicao\P4209\ConfiguracoesController;
use App\Http\Controllers\Expedicao\P4209\RelatoriosController;
use Illuminate\Support\Facades\Route;

Route::middleware(['fleetbase.api'])->group(function () {
    Route::get('/v1/expedicao/settings', [ConfiguracoesController::class, 'index']);
    // Literal antes do parâmetro {categoria}.
    Route::get('/v1/expedicao/settings/auditoria', [ConfiguracoesController::class, 'auditoria']);
    Route::get('/v1/expedicao/settings/{categoria}', [ConfiguracoesController::class, 'mostrar'])
        ->where('categoria', '[a-z_]+');
    Route::put('/v1/expedicao/settings/{categoria}', [ConfiguracoesController::class, 'atualizar'])
        ->where('categoria', '[a-z_]+');

    Route::get('/v1/expedicao/flags', [ConfiguracoesController::class, 'flags']);
    Route::put('/v1/expedicao/flags/{flag}', [ConfiguracoesController::class, 'atualizarFlag'])
        ->where('flag', '[a-z0-9_]+');

    Route::get('/v1/expedicao/relatorios/resumo', [RelatoriosController::class, 'resumo']);
    Route::get('/v1/expedicao/relatorios/tentativas-entrega', [RelatoriosController::class, 'tentativasEntrega']);
    Route::get('/v1/expedicao/relatorios/widgets-home', [RelatoriosController::class, 'widgetsHome']);
});
