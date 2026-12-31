<?php

namespace Tests\Feature;

use App\Models\Expedicao\P4209\AuditoriaConfiguracao;
use Fleetbase\Http\Middleware\EnsureFleetbaseConfigured;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * P4.2-09: rotas /v1/expedicao/settings, /flags e /relatorios registradas no
 * grupo fleetbase.api (API key da organização), falham fechado sem credencial
 * (401) e a auditoria é append-only. Sem banco.
 */
class ExpedicaoP4209RotasTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->marcarFleetbaseConfiguradoNosTestes();
    }

    private function marcarFleetbaseConfiguradoNosTestes(): void
    {
        if (!class_exists(EnsureFleetbaseConfigured::class)) {
            return;
        }
        $propriedade = new \ReflectionProperty(EnsureFleetbaseConfigured::class, 'configured');
        $propriedade->setAccessible(true);
        $propriedade->setValue(null, true);
    }

    /**
     * @return array<string, array{0: string, 1: string}>
     */
    public static function rotasP4209(): array
    {
        return [
            'GET settings'                 => ['GET', '/v1/expedicao/settings'],
            'GET settings auditoria'       => ['GET', '/v1/expedicao/settings/auditoria'],
            'GET settings categoria'       => ['GET', '/v1/expedicao/settings/mapa'],
            'PUT settings categoria'       => ['PUT', '/v1/expedicao/settings/mapa'],
            'GET flags'                    => ['GET', '/v1/expedicao/flags'],
            'PUT flags flag'               => ['PUT', '/v1/expedicao/flags/p4_2_09_relatorios_settings'],
            'GET relatorios resumo'        => ['GET', '/v1/expedicao/relatorios/resumo'],
            'GET relatorios tentativas'    => ['GET', '/v1/expedicao/relatorios/tentativas-entrega'],
            'GET relatorios widgets-home'  => ['GET', '/v1/expedicao/relatorios/widgets-home'],
        ];
    }

    public function test_rotas_p4209_registradas_com_fleetbase_api(): void
    {
        $rotas = [];
        foreach (Route::getRoutes() as $rota) {
            $uri = '/' . ltrim($rota->uri(), '/');
            foreach ($rota->methods() as $metodo) {
                if (in_array($metodo, ['HEAD', 'OPTIONS'], true)) {
                    continue;
                }
                $rotas[$metodo . ' ' . $uri] = $rota;
            }
        }

        $esperadas = [
            'GET /v1/expedicao/settings',
            'GET /v1/expedicao/settings/auditoria',
            'GET /v1/expedicao/settings/{categoria}',
            'PUT /v1/expedicao/settings/{categoria}',
            'GET /v1/expedicao/flags',
            'PUT /v1/expedicao/flags/{flag}',
            'GET /v1/expedicao/relatorios/resumo',
            'GET /v1/expedicao/relatorios/tentativas-entrega',
            'GET /v1/expedicao/relatorios/widgets-home',
        ];

        foreach ($esperadas as $chave) {
            $this->assertArrayHasKey($chave, $rotas, "rota P4.2-09 ausente: {$chave}");
            $this->assertContains('fleetbase.api', $rotas[$chave]->gatherMiddleware(), "rota sem fleetbase.api: {$chave}");
        }

        // Literal /settings/auditoria não é capturada por /settings/{categoria}.
        $this->assertStringEndsWith('ConfiguracoesController@auditoria', $rotas['GET /v1/expedicao/settings/auditoria']->getActionName());
        $this->assertStringEndsWith('ConfiguracoesController@mostrar', $rotas['GET /v1/expedicao/settings/{categoria}']->getActionName());
    }

    /**
     * @dataProvider rotasP4209
     */
    public function test_rotas_p4209_sem_credencial_respondem_401(string $metodo, string $caminho): void
    {
        $resposta = $this->call($metodo, $caminho, [], [], [], ['HTTP_ACCEPT' => 'application/json']);
        $resposta->assertStatus(401);
        $this->assertStringNotContainsString('stack', strtolower((string) $resposta->getContent()));
    }

    public function test_auditoria_e_append_only(): void
    {
        $auditoria = new AuditoriaConfiguracao();
        $auditoria->exists = true;
        $auditoria->uuid = '00000000-0000-4000-8000-000000000000';
        $auditoria->company_uuid = '0a000000-0000-4000-8000-000000000001';
        $auditoria->acao = 'configuracao.atualizada';
        $auditoria->recurso = 'mapa';

        try {
            $auditoria->save();
            $this->fail('update de auditoria deveria lançar LogicException');
        } catch (\LogicException $e) {
            $this->assertStringContainsString('append-only', $e->getMessage());
        }

        try {
            $auditoria->delete();
            $this->fail('delete de auditoria deveria lançar LogicException');
        } catch (\LogicException $e) {
            $this->assertStringContainsString('append-only', $e->getMessage());
        }
    }
}
