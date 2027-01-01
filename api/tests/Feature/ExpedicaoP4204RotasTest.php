<?php

namespace Tests\Feature;

use Fleetbase\Http\Middleware\EnsureFleetbaseConfigured;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * P4.2-04: 24 rotas de console registradas no grupo fleetbase.api, 401 sem
 * credencial, sem rotas de motorista em v1 (C-14), CORS sem wildcard (C-12).
 */
class ExpedicaoP4204RotasTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (class_exists(EnsureFleetbaseConfigured::class)) {
            $propriedade = new \ReflectionProperty(EnsureFleetbaseConfigured::class, 'configured');
            $propriedade->setAccessible(true);
            $propriedade->setValue(null, true);
        }
    }

    /** @return array<int, array{0:string,1:string}> */
    public static function rotas(): array
    {
        $id = '0a000000-0000-4000-8000-000000000001';
        $mot = '0a000000-0000-4000-8000-0000000000a1';
        return [
            ['GET', '/v1/expedicao/turnos'],
            ['POST', '/v1/expedicao/turnos'],
            ['GET', '/v1/expedicao/turnos/auditoria'],
            ['GET', '/v1/expedicao/turnos/horas'],
            ['GET', '/v1/expedicao/turnos/intervalos'],
            ['POST', '/v1/expedicao/turnos/intervalos'],
            ['PATCH', '/v1/expedicao/turnos/intervalos/'.$id],
            ['DELETE', '/v1/expedicao/turnos/intervalos/'.$id],
            ['GET', '/v1/expedicao/turnos/jornadas'],
            ['POST', '/v1/expedicao/turnos/jornadas'],
            ['PATCH', '/v1/expedicao/turnos/jornadas/'.$id],
            ['GET', '/v1/expedicao/turnos/disponibilidade'],
            ['PUT', '/v1/expedicao/turnos/disponibilidade/'.$mot],
            ['POST', '/v1/expedicao/turnos/disponibilidade/'.$mot.'/aprovar'],
            ['POST', '/v1/expedicao/turnos/disponibilidade/'.$mot.'/recusar'],
            ['GET', '/v1/expedicao/turnos/ausencias'],
            ['POST', '/v1/expedicao/turnos/ausencias'],
            ['POST', '/v1/expedicao/turnos/ausencias/'.$id.'/aprovar'],
            ['POST', '/v1/expedicao/turnos/ausencias/'.$id.'/recusar'],
            ['DELETE', '/v1/expedicao/turnos/ausencias/'.$id],
            ['GET', '/v1/expedicao/turnos/'.$id],
            ['PATCH', '/v1/expedicao/turnos/'.$id],
            ['POST', '/v1/expedicao/turnos/'.$id.'/publicar'],
            ['POST', '/v1/expedicao/turnos/'.$id.'/cancelar'],
        ];
    }

    public function test_24_rotas_registradas_em_fleetbase_api(): void
    {
        $rotas = [];
        foreach (Route::getRoutes() as $rota) {
            foreach ($rota->methods() as $metodo) {
                if (in_array($metodo, ['HEAD', 'OPTIONS'], true)) {
                    continue;
                }
                $rotas[$metodo.' /'.ltrim($rota->uri(), '/')] = $rota;
            }
        }
        $esperadas = [
            'GET /v1/expedicao/turnos', 'POST /v1/expedicao/turnos', 'GET /v1/expedicao/turnos/auditoria', 'GET /v1/expedicao/turnos/horas',
            'GET /v1/expedicao/turnos/intervalos', 'POST /v1/expedicao/turnos/intervalos', 'PATCH /v1/expedicao/turnos/intervalos/{id}', 'DELETE /v1/expedicao/turnos/intervalos/{id}',
            'GET /v1/expedicao/turnos/jornadas', 'POST /v1/expedicao/turnos/jornadas', 'PATCH /v1/expedicao/turnos/jornadas/{id}',
            'GET /v1/expedicao/turnos/disponibilidade', 'PUT /v1/expedicao/turnos/disponibilidade/{motorista}',
            'POST /v1/expedicao/turnos/disponibilidade/{motorista}/aprovar', 'POST /v1/expedicao/turnos/disponibilidade/{motorista}/recusar',
            'GET /v1/expedicao/turnos/ausencias', 'POST /v1/expedicao/turnos/ausencias', 'POST /v1/expedicao/turnos/ausencias/{id}/aprovar',
            'POST /v1/expedicao/turnos/ausencias/{id}/recusar', 'DELETE /v1/expedicao/turnos/ausencias/{id}',
            'GET /v1/expedicao/turnos/{id}', 'PATCH /v1/expedicao/turnos/{id}', 'POST /v1/expedicao/turnos/{id}/publicar', 'POST /v1/expedicao/turnos/{id}/cancelar',
        ];
        $this->assertCount(24, $esperadas);
        foreach ($esperadas as $chave) {
            $this->assertArrayHasKey($chave, $rotas, "rota P4.2-04 ausente: {$chave}");
            $this->assertContains('fleetbase.api', $rotas[$chave]->gatherMiddleware(), "rota sem fleetbase.api: {$chave}");
        }
        // C-14: rotas de motorista não são expostas em v1.
        foreach (array_keys($rotas) as $chave) {
            $this->assertStringNotContainsString('/v1/expedicao/motorista', $chave);
        }
        // C-12: sem CORS curinga e /v1/expedicao/turnos fica no grupo CORS v1/* apenas com origem explícita.
        $this->assertNotContains('*', (array) config('cors.allowed_origins'));
    }

    /**
     * @dataProvider rotas
     */
    public function test_rotas_p4204_sem_credencial_respondem_401(string $metodo, string $caminho): void
    {
        $resposta = $this->call($metodo, $caminho, [], [], [], ['HTTP_ACCEPT' => 'application/json']);
        $resposta->assertStatus(401);
        $this->assertStringNotContainsString('stack', strtolower((string) $resposta->getContent()));
    }
}
