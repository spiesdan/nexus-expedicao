<?php

namespace Tests\Feature;

use App\Http\Controllers\Expedicao\P4209\ConfiguracoesController;
use App\Http\Controllers\Expedicao\P4209\RelatoriosController;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * P4.2-09 em MySQL 8.4 limpo (job seed-mysql do CI; G2_MYSQL_TEST=true):
 * settings/flags por organização com auditoria, cache por tenant, validação
 * fail-closed (415/413/400/422), segredos só em config do servidor e
 * relatórios sob demanda desligados por padrão (flag) sem PII e isolados por
 * company_uuid.
 */
class ExpedicaoP4209MysqlTest extends TestCase
{
    private const A = '0a000000-0000-4000-8000-000000000001';
    private const B = '0b000000-0000-4000-8000-000000000002';

    private static bool $migrado = false;

    protected function setUp(): void
    {
        parent::setUp();
        if ((string) getenv('G2_MYSQL_TEST') !== 'true') {
            $this->markTestSkipped('G2_MYSQL_TEST=true não definido (job seed-mysql do CI).');
        }
        if (!self::$migrado) {
            // P4209_TEST_NO_MIGRATE=true só para execução local reduzida (banco
            // preparado à mão com a migration P4.2-09 + tabelas mínimas); no CI
            // (seed-mysql) roda o migrate:fresh completo sempre.
            if ((string) getenv('P4209_TEST_NO_MIGRATE') !== 'true') {
                Artisan::call('migrate:fresh', ['--force' => true]);
            }
            self::$migrado = true;
        }

        foreach (['expedicao_p4209_auditoria', 'expedicao_p4209_flags', 'expedicao_p4209_configuracoes', 'delivery_attempts', 'orders'] as $tabela) {
            if (DB::getSchemaBuilder()->hasTable($tabela)) {
                DB::table($tabela)->delete();
            }
        }
        // Autossuficiente em MySQL limpo (migrate:fresh): este teste pode rodar
        // antes do ExpedicaoSeedG2MysqlTest (ordem alfabética) e orders.company_uuid
        // tem FK para companies.uuid. Cria as companies A/B sintéticas de forma
        // idempotente (owner_uuid fica NULL; a FK para users aceita NULL).
        foreach ([self::A => 'a', self::B => 'b'] as $companyUuid => $sufixo) {
            DB::table('companies')->updateOrInsert(
                ['uuid' => $companyUuid],
                [
                    'name'          => 'Sintetica P4209 '.strtoupper($sufixo),
                    'slug'          => 'sintetica-p4209-'.$sufixo,
                    'owner_uuid'    => null,
                    'description'   => 'Fixture sintetica P4.2-09 (sem dado real)',
                    'status'        => 'active',
                    'currency'      => 'BRL',
                    'country'       => 'BR',
                    'timezone'      => 'America/Sao_Paulo',
                    'options'       => json_encode(['synthetic' => true]),
                    'meta'          => json_encode(['synthetic' => true]),
                    'type'          => 'shipper',
                    'created_at'    => '2026-12-01 00:00:00',
                    'updated_at'    => '2026-12-01 00:00:00',
                ]
            );
        }
        Cache::flush();
        config(['expedicao_p4209.segredos' => array_fill_keys(['google_maps', 'fcm', 'apns', 'whatsapp', 'smtp'], '')]);

        Route::middleware([StartSession::class])->prefix('__p4209')->group(function () {
            Route::get('/settings', [ConfiguracoesController::class, 'index']);
            Route::get('/settings/auditoria', [ConfiguracoesController::class, 'auditoria']);
            Route::get('/settings/{categoria}', [ConfiguracoesController::class, 'mostrar'])->where('categoria', '[a-z_]+');
            Route::put('/settings/{categoria}', [ConfiguracoesController::class, 'atualizar'])->where('categoria', '[a-z_]+');
            Route::get('/flags', [ConfiguracoesController::class, 'flags']);
            Route::put('/flags/{flag}', [ConfiguracoesController::class, 'atualizarFlag'])->where('flag', '[a-z0-9_]+');
            Route::get('/relatorios/resumo', [RelatoriosController::class, 'resumo']);
            Route::get('/relatorios/tentativas-entrega', [RelatoriosController::class, 'tentativasEntrega']);
            Route::get('/relatorios/widgets-home', [RelatoriosController::class, 'widgetsHome']);
        });
    }

    private function como(string $company): self
    {
        return $this->withSession(['company' => $company]);
    }

    private function chamar(string $metodo, string $uri, string $conteudo = '', string $contentType = 'application/json', ?string $company = null): \Illuminate\Testing\TestResponse
    {
        $server = ['CONTENT_TYPE' => $contentType, 'HTTP_ACCEPT' => 'application/json'];
        $teste = $company ? $this->como($company) : $this;

        return $teste->call($metodo, $uri, [], [], [], $server, $conteudo);
    }

    private function semearPedido(string $company, string $uuid, string $status, string $criadoEm, string $nota = 'NOTA-PII-NAO-VAZAR'): void
    {
        DB::table('orders')->insert([
            'uuid'         => $uuid,
            'public_id'    => 'order_'.substr(md5($uuid), 0, 10),
            'company_uuid' => $company,
            'status'       => $status,
            'notes'        => $nota,
            'meta'         => json_encode(['customer' => 'CLIENTE-PII-NAO-VAZAR']),
            'created_at'   => $criadoEm,
            'updated_at'   => $criadoEm,
            'deleted_at'   => null,
        ]);
    }

    private function semearTentativa(string $company, string $uuid, string $orderUuid, string $status, string $reason, ?string $outcome, string $ocorridoEm): void
    {
        DB::table('delivery_attempts')->insert([
            'uuid'           => $uuid,
            'public_id'      => 'attempt_'.substr(md5($uuid), 0, 10),
            'company_uuid'   => $company,
            'order_uuid'     => $orderUuid,
            'number'         => 1,
            'reason'         => $reason,
            'status'         => $status,
            'outcome'        => $outcome,
            'neighbour_name' => 'VIZINHO-PII-NAO-VAZAR',
            'note'           => 'NOTA-ENTREGA-PII-NAO-VAZAR',
            'occurred_at'    => $ocorridoEm,
            'created_at'     => $ocorridoEm,
            'updated_at'     => $ocorridoEm,
            'deleted_at'     => null,
        ]);
    }

    public function test_settings_defaults_validacao_auditoria_e_cache_por_tenant(): void
    {
        $r = $this->como(self::A)->getJson('/__p4209/settings');
        $r->assertOk();
        $this->assertSame('p4209-v1', $r->json('data.versao'));
        $this->assertSame(
            ['mapa', 'notificacoes', 'push', 'routing', 'dispatch', 'orchestrator', 'custom_fields', 'retencao', 'provedores', 'expedicao'],
            array_keys((array) $r->json('data.categorias'))
        );
        $this->assertSame('openstreetmap', $r->json('data.categorias.mapa.valores.provedor'));
        $this->assertSame(200, $r->json('data.categorias.expedicao.valores.limite_selecao'));
        $this->assertSame('no-store, private', $r->headers->get('Cache-Control'));

        // Chave/valor inválidos: 422 sem gravar nem auditar.
        $r = $this->como(self::A)->putJson('/__p4209/settings/mapa', ['campo_x' => 1]);
        $r->assertStatus(422);
        $this->assertSame('configuracao_invalida', $r->json('codigo'));
        $this->assertArrayHasKey('campo_x', (array) $r->json('erros'));

        $r = $this->como(self::A)->putJson('/__p4209/settings/mapa', ['distancia_max_km' => '300']);
        $r->assertStatus(422);
        $this->assertArrayHasKey('distancia_max_km', (array) $r->json('erros'));

        // SEG-02: tiles_url com userinfo ou segredo na query é 422 e não grava/audita.
        foreach (['https://usuario:senha@tiles.exemplo.test/x', 'https://tiles.exemplo.test/x?token=abc', 'https://tiles.exemplo.test/x?api_key=abc'] as $urlProibida) {
            $r = $this->como(self::A)->putJson('/__p4209/settings/mapa', ['tiles_url' => $urlProibida]);
            $r->assertStatus(422);
            $this->assertArrayHasKey('tiles_url', (array) $r->json('erros'));
        }
        $this->assertSame(0, (int) DB::table('expedicao_p4209_configuracoes')->count());
        $this->assertSame(0, (int) DB::table('expedicao_p4209_auditoria')->count());

        // Categoria desconhecida: 404.
        $this->como(self::A)->getJson('/__p4209/settings/inexistente')->assertStatus(404);
        $this->como(self::A)->putJson('/__p4209/settings/inexistente', ['x' => 1])->assertStatus(404);

        // Contrato de requisição fail-closed.
        $this->chamar('PUT', '/__p4209/settings/mapa', '{"provedor":"google"}', 'text/plain', self::A)->assertStatus(415);
        $this->chamar('PUT', '/__p4209/settings/mapa', '{nao-json', 'application/json', self::A)->assertStatus(400);
        $this->chamar('PUT', '/__p4209/settings/mapa', '[]', 'application/json', self::A)->assertStatus(422);
        $this->chamar('PUT', '/__p4209/settings/mapa', '{}', 'application/json', self::A)->assertStatus(422);
        $grande = json_encode(['provedor' => 'google', 'lixo' => str_repeat('a', 17000)]);
        $this->chamar('PUT', '/__p4209/settings/mapa', (string) $grande, 'application/json', self::A)->assertStatus(413);

        // Update válido em A: grava override, audita e invalida só o cache de A.
        $r = $this->como(self::A)->putJson('/__p4209/settings/mapa', ['provedor' => 'openfreemap', 'distancia_max_km' => 300]);
        $r->assertOk();
        $this->assertTrue($r->json('meta.alterado'));
        $this->assertSame('openfreemap', $r->json('data.valores.provedor'));
        $this->assertSame(300, $r->json('data.valores.distancia_max_km'));
        $this->assertEqualsCanonicalizing(['provedor', 'distancia_max_km'], (array) $r->json('data.sobrescritos'));
        $this->assertSame(500, $r->json('meta.alteracoes.distancia_max_km.antes'));
        $this->assertSame(300, $r->json('meta.alteracoes.distancia_max_km.depois'));

        $this->assertSame(2, (int) DB::table('expedicao_p4209_configuracoes')->where('company_uuid', self::A)->count());
        $this->assertSame(0, (int) DB::table('expedicao_p4209_configuracoes')->where('company_uuid', self::B)->count());

        $auditoria = DB::table('expedicao_p4209_auditoria')->where('company_uuid', self::A)->get();
        $this->assertCount(1, $auditoria);
        $this->assertSame('configuracao.atualizada', $auditoria[0]->acao);
        $this->assertSame('mapa', $auditoria[0]->recurso);
        $this->assertSame('api_key', $auditoria[0]->ator_tipo);
        $this->assertSame(['provedor' => 'openstreetmap', 'distancia_max_km' => 500], json_decode($auditoria[0]->antes, true));
        $this->assertSame(['provedor' => 'openfreemap', 'distancia_max_km' => 300], json_decode($auditoria[0]->depois, true));

        // Cache por tenant: A tem chave própria; B não herdou nada.
        $this->assertTrue(Cache::has('expedicao:p4209:tenant:'.self::A.':settings:mapa'));
        $this->assertFalse(Cache::has('expedicao:p4209:tenant:'.self::B.':settings:mapa'));

        // B enxerga padrões, nunca os overrides de A.
        $rb = $this->como(self::B)->getJson('/__p4209/settings/mapa');
        $rb->assertOk();
        $this->assertSame('openstreetmap', $rb->json('data.valores.provedor'));
        $this->assertSame(500, $rb->json('data.valores.distancia_max_km'));
        $this->assertSame([], (array) $rb->json('data.sobrescritos'));
        $this->assertTrue(Cache::has('expedicao:p4209:tenant:'.self::B.':settings:mapa'));

        // B atualiza sem tocar A nem a auditoria de A.
        $this->como(self::B)->putJson('/__p4209/settings/mapa', ['provedor' => 'google'])->assertOk();
        $this->assertSame(1, (int) DB::table('expedicao_p4209_auditoria')->where('company_uuid', self::A)->count());
        $this->assertSame(1, (int) DB::table('expedicao_p4209_auditoria')->where('company_uuid', self::B)->count());
        $this->assertSame('openfreemap', $this->como(self::A)->getJson('/__p4209/settings/mapa')->json('data.valores.provedor'));
        $this->assertSame('google', $this->como(self::B)->getJson('/__p4209/settings/mapa')->json('data.valores.provedor'));

        // Reenviar o mesmo valor não grava nem audita.
        $r = $this->como(self::A)->putJson('/__p4209/settings/mapa', ['provedor' => 'openfreemap']);
        $r->assertOk();
        $this->assertFalse($r->json('meta.alterado'));
        $this->assertSame(1, (int) DB::table('expedicao_p4209_auditoria')->where('company_uuid', self::A)->count());

        // Voltar ao padrão remove o override e invalida o cache.
        $r = $this->como(self::A)->putJson('/__p4209/settings/mapa', ['provedor' => 'openstreetmap']);
        $r->assertOk();
        $this->assertTrue($r->json('meta.alterado'));
        $this->assertNotContains('provedor', array_map('strval', (array) $r->json('data.sobrescritos')));
        $this->assertSame(1, (int) DB::table('expedicao_p4209_configuracoes')->where('company_uuid', self::A)->count());
        $this->assertSame(['distancia_max_km' => 300], Cache::get('expedicao:p4209:tenant:'.self::A.':settings:mapa'));
        $this->assertSame('openstreetmap', $this->como(self::A)->getJson('/__p4209/settings/mapa')->json('data.valores.provedor'));

        // Auditoria: só da própria organização, ordem desc, limite e total.
        $this->assertSame(2, (int) DB::table('expedicao_p4209_auditoria')->where('company_uuid', self::A)->count());
        $ra = $this->como(self::A)->getJson('/__p4209/settings/auditoria?limite=1');
        $ra->assertOk();
        $this->assertCount(1, (array) $ra->json('data'));
        $this->assertSame(2, $ra->json('meta.total'));
        $this->assertSame('mapa', $ra->json('data.0.recurso'));
        $this->assertStringNotContainsString(self::B, (string) $ra->getContent());
        $rB = $this->como(self::B)->getJson('/__p4209/settings/auditoria');
        $rB->assertOk();
        $this->assertCount(1, (array) $rB->json('data'));
        $this->assertStringNotContainsString(self::A, (string) $rB->getContent());

        // append-only no banco: update/delete diretos pela model lançam LogicException.
        $model = \App\Models\Expedicao\P4209\AuditoriaConfiguracao::query()->where('company_uuid', self::A)->firstOrFail();
        $this->expectException(\LogicException::class);
        $model->delete();
    }

    public function test_flags_desligadas_por_padrao_e_isolamento_por_organizacao(): void
    {
        $r = $this->como(self::A)->getJson('/__p4209/flags');
        $r->assertOk();
        $flags = (array) $r->json('data');
        $this->assertCount(10, $flags);
        foreach ($flags as $item) {
            $this->assertFalse($item['habilitada'], $item['flag']);
            $this->assertFalse($item['padrao'], $item['flag']);
        }

        $this->como(self::A)->putJson('/__p4209/flags/flag_inexistente', ['habilitada' => true])->assertStatus(404);
        $this->como(self::A)->putJson('/__p4209/flags/p4_2_09_relatorios_settings', ['habilitada' => 'true'])->assertStatus(422);
        $this->como(self::A)->putJson('/__p4209/flags/p4_2_09_relatorios_settings', ['habilitada' => true, 'extra' => 1])->assertStatus(422);
        $this->assertSame(0, (int) DB::table('expedicao_p4209_flags')->count());

        $r = $this->como(self::A)->putJson('/__p4209/flags/p4_2_09_relatorios_settings', ['habilitada' => true]);
        $r->assertOk();
        $this->assertTrue($r->json('data.habilitada'));
        $this->assertTrue($r->json('data.alterada'));
        $this->assertSame(1, (int) DB::table('expedicao_p4209_flags')->where('company_uuid', self::A)->count());
        $aud = DB::table('expedicao_p4209_auditoria')->where('company_uuid', self::A)->get();
        $this->assertCount(1, $aud);
        $this->assertSame('flag.atualizada', $aud[0]->acao);
        $this->assertSame('p4_2_09_relatorios_settings', $aud[0]->recurso);
        $this->assertSame(['habilitada' => false], json_decode($aud[0]->antes, true));
        $this->assertSame(['habilitada' => true], json_decode($aud[0]->depois, true));

        // B segue desligada (default) e sem auditoria.
        foreach ((array) $this->como(self::B)->getJson('/__p4209/flags')->json('data') as $item) {
            $this->assertFalse($item['habilitada'], $item['flag']);
        }
        $this->assertSame(0, (int) DB::table('expedicao_p4209_auditoria')->where('company_uuid', self::B)->count());
        $this->assertTrue(Cache::has('expedicao:p4209:tenant:'.self::B.':flags'));
        $this->assertSame([], Cache::get('expedicao:p4209:tenant:'.self::B.':flags'));

        // Reenviar true não audita de novo.
        $r = $this->como(self::A)->putJson('/__p4209/flags/p4_2_09_relatorios_settings', ['habilitada' => true]);
        $r->assertOk();
        $this->assertFalse($r->json('data.alterada'));
        $this->assertSame(1, (int) DB::table('expedicao_p4209_auditoria')->where('company_uuid', self::A)->count());

        // Desligar volta ao padrão: remove a linha, audita e invalida o cache.
        $r = $this->como(self::A)->putJson('/__p4209/flags/p4_2_09_relatorios_settings', ['habilitada' => false]);
        $r->assertOk();
        $this->assertTrue($r->json('data.alterada'));
        $this->assertFalse($r->json('data.habilitada'));
        $this->assertSame(0, (int) DB::table('expedicao_p4209_flags')->where('company_uuid', self::A)->count());
        $this->assertSame(2, (int) DB::table('expedicao_p4209_auditoria')->where('company_uuid', self::A)->count());
        $this->assertSame([], Cache::get('expedicao:p4209:tenant:'.self::A.':flags'));
        $this->assertFalse((bool) $this->como(self::A)->getJson('/__p4209/flags')->json('data.7.habilitada'));
    }

    public function test_relatorios_sob_demanda_desligados_por_padrao_sem_pii_e_isolados(): void
    {
        $this->semearPedido(self::A, 'a0000000-0000-4000-8000-00000000a001', 'created', '2026-12-10 09:00:00');
        $this->semearPedido(self::A, 'a0000000-0000-4000-8000-00000000a002', 'dispatched', '2026-12-11 09:00:00');
        $this->semearPedido(self::A, 'a0000000-0000-4000-8000-00000000a003', 'completed', '2026-12-12 09:00:00');
        $this->semearPedido(self::A, 'a0000000-0000-4000-8000-00000000a004', 'created', '2026-11-01 09:00:00');
        $this->semearPedido(self::B, 'b0000000-0000-4000-8000-00000000b001', 'completed', '2026-12-10 09:00:00');
        $this->semearPedido(self::B, 'b0000000-0000-4000-8000-00000000b002', 'completed', '2026-12-11 09:00:00');

        $this->semearTentativa(self::A, 'a1000000-0000-4000-8000-00000000a001', 'a0000000-0000-4000-8000-00000000a001', 'awaiting_dispatch', 'absent', 'reschedule', '2026-12-10 11:00:00');
        $this->semearTentativa(self::A, 'a1000000-0000-4000-8000-00000000a002', 'a0000000-0000-4000-8000-00000000a002', 'applied', 'refused', null, '2026-12-11 11:00:00');
        $this->semearTentativa(self::A, 'a1000000-0000-4000-8000-00000000a003', 'a0000000-0000-4000-8000-00000000a003', 'returned', 'absent', 'depot', '2026-12-12 11:00:00');
        $this->semearTentativa(self::A, 'a1000000-0000-4000-8000-00000000a004', 'a0000000-0000-4000-8000-00000000a004', 'returned', 'absent', 'depot', '2026-11-01 11:00:00');
        $this->semearTentativa(self::B, 'b1000000-0000-4000-8000-00000000b001', 'b0000000-0000-4000-8000-00000000b001', 'returned', 'refused', 'depot', '2026-12-10 11:00:00');
        $this->semearTentativa(self::B, 'b1000000-0000-4000-8000-00000000b002', 'b0000000-0000-4000-8000-00000000b002', 'returned', 'refused', 'depot', '2026-12-11 11:00:00');

        // Default: módulo desligado para A e B -> 404 uniforme nos 3 endpoints.
        foreach (['resumo', 'tentativas-entrega', 'widgets-home'] as $rel) {
            $r = $this->como(self::A)->getJson('/__p4209/relatorios/'.$rel.'?de=2026-12-01&ate=2026-12-31');
            $r->assertStatus(404);
            $this->assertSame('modulo_desativado', $r->json('codigo'));
            $this->assertSame('no-store, private', $r->headers->get('Cache-Control'));
        }

        // Habilita só A.
        $this->como(self::A)->putJson('/__p4209/flags/p4_2_09_relatorios_settings', ['habilitada' => true])->assertOk();

        $r = $this->como(self::A)->getJson('/__p4209/relatorios/resumo?de=2026-12-01&ate=2026-12-31');
        $r->assertOk();
        $this->assertSame('sob-demanda', $r->headers->get('X-Expedicao-Relatorio'));
        $this->assertSame('no-store, private', $r->headers->get('Cache-Control'));
        $this->assertSame(['de' => '2026-12-01', 'ate' => '2026-12-31'], $r->json('data.periodo'));
        $this->assertSame(3, $r->json('data.pedidos.total'));
        $this->assertSame(['completed' => 1, 'created' => 1, 'dispatched' => 1], $r->json('data.pedidos.por_status'));
        $this->assertSame(3, $r->json('data.tentativas_entrega.total'));
        $this->assertSame(['applied' => 1, 'awaiting_dispatch' => 1, 'returned' => 1], $r->json('data.tentativas_entrega.por_status'));
        $this->assertSame(['absent' => 2, 'refused' => 1], $r->json('data.tentativas_entrega.por_motivo'));
        $this->assertSame(['depot' => 1, 'reschedule' => 1, 'sem_resultado' => 1], $r->json('data.tentativas_entrega.por_resultado'));

        // Sem PII: nome/nota/endereço/uuid de pedido não aparecem na resposta.
        $corpo = (string) $r->getContent();
        foreach (['PII-NAO-VAZAR', 'VIZINHO', 'CLIENTE', 'NOTA-ENTREGA', 'a0000000-0000-4000-8000-00000000a001', 'b0000000-0000-4000-8000-00000000b001'] as $proibido) {
            $this->assertStringNotContainsString($proibido, $corpo, "relatório vazou {$proibido}");
        }
        $this->assertStringNotContainsString(self::B, $corpo);
        $chaves = array_keys((array) $r->json('data'));
        $this->assertSame(['periodo', 'pedidos', 'tentativas_entrega', 'gerado_em'], $chaves);

        $rt = $this->como(self::A)->getJson('/__p4209/relatorios/tentativas-entrega?de=2026-12-01&ate=2026-12-31');
        $rt->assertOk();
        $this->assertSame(3, $rt->json('data.total'));
        $this->assertSame(['absent' => 2, 'refused' => 1], $rt->json('data.por_motivo'));
        $this->assertSame(['depot' => 1, 'reschedule' => 1, 'sem_resultado' => 1], $rt->json('data.por_resultado'));

        $rw = $this->como(self::A)->getJson('/__p4209/relatorios/widgets-home?de=2026-12-01&ate=2026-12-31');
        $rw->assertOk();
        $this->assertSame(3, $rw->json('data.widgets.pedidos_no_periodo'));
        $this->assertSame(2, $rw->json('data.widgets.pedidos_em_aberto'));
        $this->assertSame(3, $rw->json('data.widgets.tentativas_no_periodo'));
        $this->assertSame(['applied' => 1, 'awaiting_dispatch' => 1, 'returned' => 1], $rw->json('data.widgets.tentativas_por_status'));

        // B continua desligada; ao habilitar B, os números são só de B.
        $this->como(self::B)->getJson('/__p4209/relatorios/resumo?de=2026-12-01&ate=2026-12-31')->assertStatus(404);
        $this->como(self::B)->putJson('/__p4209/flags/p4_2_09_relatorios_settings', ['habilitada' => true])->assertOk();
        $rb = $this->como(self::B)->getJson('/__p4209/relatorios/resumo?de=2026-12-01&ate=2026-12-31');
        $rb->assertOk();
        $this->assertSame(2, $rb->json('data.pedidos.total'));
        $this->assertSame(['completed' => 2], $rb->json('data.pedidos.por_status'));
        $this->assertSame(2, $rb->json('data.tentativas_entrega.total'));
        $this->assertSame(['refused' => 2], $rb->json('data.tentativas_entrega.por_motivo'));

        // Período inválido / longo demais / formato errado -> 422.
        $this->como(self::A)->getJson('/__p4209/relatorios/resumo?de=2026-13-01&ate=2026-12-31')->assertStatus(422)->assertJsonPath('codigo', 'periodo_invalido');
        $this->como(self::A)->getJson('/__p4209/relatorios/resumo?de=2026-12-31&ate=2026-12-01')->assertStatus(422)->assertJsonPath('codigo', 'periodo_invalido');
        $this->como(self::A)->getJson('/__p4209/relatorios/resumo?de=2026-01-01&ate=2026-12-31')->assertStatus(422)->assertJsonPath('codigo', 'periodo_muito_longo');
        $this->como(self::A)->getJson('/__p4209/relatorios/resumo?de[]=2026-12-01')->assertStatus(422)->assertJsonPath('codigo', 'periodo_invalido');
    }

    public function test_provedores_usam_secret_do_servidor_e_nunca_vazam_valor(): void
    {
        $segredo = 'valor-segredo-sintetico-42';
        config(['expedicao_p4209.segredos.google_maps' => $segredo]);

        $r = $this->como(self::A)->getJson('/__p4209/settings/provedores');
        $r->assertOk();
        $this->assertStringNotContainsString($segredo, (string) $r->getContent());
        $provedores = [];
        foreach ((array) $r->json('data.provedores') as $p) {
            $provedores[$p['chave']] = $p;
        }
        $this->assertTrue($provedores['google_maps']['segredo_configurado']);
        $this->assertFalse($provedores['google_maps']['ativo']);
        $this->assertFalse($provedores['fcm']['segredo_configurado']);
        $this->assertFalse($provedores['smtp']['segredo_configurado']);

        $r = $this->como(self::A)->putJson('/__p4209/settings/provedores', ['google_maps_ativo' => true]);
        $r->assertOk();
        $this->assertTrue($r->json('data.valores.google_maps_ativo'));
        $apos = [];
        foreach ((array) $r->json('data.provedores') as $p) {
            $apos[$p['chave']] = $p;
        }
        $this->assertTrue($apos['google_maps']['ativo']);
        $this->assertTrue($apos['google_maps']['segredo_configurado']);
        $this->assertFalse($apos['fcm']['ativo']);
        $this->assertStringNotContainsString($segredo, (string) $r->getContent());
        $this->assertStringNotContainsString($segredo, (string) DB::table('expedicao_p4209_auditoria')->value('depois'));
        $this->assertSame(0, (int) DB::table('expedicao_p4209_configuracoes')->where('chave', 'like', '%secret%')->count());
        foreach (DB::table('expedicao_p4209_configuracoes')->pluck('valor') as $valorGravado) {
            $this->assertStringNotContainsString($segredo, (string) $valorGravado);
        }

        // Segredo no corpo é recusado e não ecoa/grava.
        $antes = (int) DB::table('expedicao_p4209_auditoria')->count();
        $r = $this->como(self::A)->putJson('/__p4209/settings/provedores', ['google_maps_secret' => $segredo]);
        $r->assertStatus(422);
        $this->assertSame('chave_secreta_proibida', $r->json('codigo'));
        $this->assertStringNotContainsString($segredo, (string) $r->getContent());
        $this->assertSame($antes, (int) DB::table('expedicao_p4209_auditoria')->count());
        $this->assertSame(1, (int) DB::table('expedicao_p4209_configuracoes')->count());

        // GET completo também não vaza o segredo.
        $this->assertStringNotContainsString($segredo, (string) $this->como(self::A)->getJson('/__p4209/settings')->getContent());
    }
}
