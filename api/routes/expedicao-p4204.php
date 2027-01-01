<?php

/*
|--------------------------------------------------------------------------
| Rotas P4.2-04 — Turnos / Horas (24 operações de console)
|--------------------------------------------------------------------------
| Adicionado pela Expedição Nexus em 2027-01-01 (ver MODIFICATIONS.md).
| Console: /v1/expedicao/turnos/** no grupo fleetbase.api (API key da org;
| company_uuid de session('company'); PAT/SSO 403). Flag p4_2_04_turnos=false
| (default) -> 404 modulo_desativado; HMAC+ator obrigatórios (p4204-v1 §5.3).
| Sem rotas de motorista em v1 (app P5 HOLD, só shape documentado).
*/

use App\Http\Controllers\Expedicao\P4204\TurnosController;
use Illuminate\Support\Facades\Route;

Route::middleware(['fleetbase.api'])->group(function () {
    Route::get('/v1/expedicao/turnos', [TurnosController::class, 'listarTurnos']);
    Route::post('/v1/expedicao/turnos', [TurnosController::class, 'criarTurno']);
    Route::get('/v1/expedicao/turnos/auditoria', [TurnosController::class, 'auditoria']);
    Route::get('/v1/expedicao/turnos/horas', [TurnosController::class, 'horas']);
    Route::get('/v1/expedicao/turnos/intervalos', [TurnosController::class, 'listarIntervalos']);
    Route::post('/v1/expedicao/turnos/intervalos', [TurnosController::class, 'criarIntervalo']);
    Route::patch('/v1/expedicao/turnos/intervalos/{id}', [TurnosController::class, 'editarIntervalo']);
    Route::delete('/v1/expedicao/turnos/intervalos/{id}', [TurnosController::class, 'cancelarIntervalo']);
    Route::get('/v1/expedicao/turnos/jornadas', [TurnosController::class, 'listarJornadas']);
    Route::post('/v1/expedicao/turnos/jornadas', [TurnosController::class, 'criarJornada']);
    Route::patch('/v1/expedicao/turnos/jornadas/{id}', [TurnosController::class, 'editarJornada']);
    Route::get('/v1/expedicao/turnos/disponibilidade', [TurnosController::class, 'listarDisponibilidade']);
    Route::put('/v1/expedicao/turnos/disponibilidade/{motorista}', [TurnosController::class, 'putDisponibilidade']);
    Route::post('/v1/expedicao/turnos/disponibilidade/{motorista}/aprovar', [TurnosController::class, 'aprovarDisponibilidade']);
    Route::post('/v1/expedicao/turnos/disponibilidade/{motorista}/recusar', [TurnosController::class, 'recusarDisponibilidade']);
    Route::get('/v1/expedicao/turnos/ausencias', [TurnosController::class, 'listarAusencias']);
    Route::post('/v1/expedicao/turnos/ausencias', [TurnosController::class, 'criarAusencia']);
    Route::post('/v1/expedicao/turnos/ausencias/{id}/aprovar', [TurnosController::class, 'aprovarAusencia']);
    Route::post('/v1/expedicao/turnos/ausencias/{id}/recusar', [TurnosController::class, 'recusarAusencia']);
    Route::delete('/v1/expedicao/turnos/ausencias/{id}', [TurnosController::class, 'cancelarAusencia']);
    Route::get('/v1/expedicao/turnos/{id}', [TurnosController::class, 'obterTurno']);
    Route::patch('/v1/expedicao/turnos/{id}', [TurnosController::class, 'editarTurno']);
    Route::post('/v1/expedicao/turnos/{id}/publicar', [TurnosController::class, 'publicarTurno']);
    Route::post('/v1/expedicao/turnos/{id}/cancelar', [TurnosController::class, 'cancelarTurno']);
});
