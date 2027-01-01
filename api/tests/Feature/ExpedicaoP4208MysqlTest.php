<?php

namespace Tests\Feature;

use App\Models\Expedicao\P4208\AuditoriaRastreio;
use App\Models\Expedicao\P4208\LinkRastreio;
use App\Http\Controllers\Expedicao\P4208\PublicoController;
use App\Http\Controllers\Expedicao\P4208\RastreioController;
use App\Support\Expedicao\P4208\InternoAuth;
use Fleetbase\Http\Middleware\EnsureFleetbaseConfigured;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * P4.2-08 em MySQL 8.4 limpo (job seed-mysql do CI; G2_MYSQL_TEST=true):
 * Live Operations (posição só em rota, cursor, filtros, isolamento A↔B),
 * links públicos (token/PIN só hash, prazo, revogação, limites, validações),
 * tracking público (allowlist sem PII/GPS/ids, 404 uniforme, anti-enumeração),
 * rate limit fail-closed, auditoria append-only e flag default false.
 */
class ExpedicaoP4208MysqlTest extends TestCase
{
    private const A = '0a000000-0000-4000-8000-000000000001';
    private const B = '0b000000-0000-4000-8000-000000000002';
    private const MOT_A = 'd0000000-0000-4000-8000-0000000000a1';
    private const MOT_B = 'd0000000-0000-4000-8000-0000000000b1';
    private const SEGREDO_INTERNO = 'segredo-interno-sintetico-0123456789abcdef';

    private static bool $migrado = false;

    protected function setUp(): void
    {
        parent::setUp();
        if ((string) getenv('G2_MYSQL_TEST') !== 'true') {
            $this->markTestSkipped('G2_MYSQL_TEST=true não definido (job seed-mysql do CI).');
        }
        if (class_exists(EnsureFleetbaseConfigured::class)) {
            $propriedade = new \ReflectionProperty(EnsureFleetbaseConfigured::class, 'configured');
            $propriedade->setAccessible(true);
            $propriedade->setValue(null, true);
        }
        if (!self::$migrado) {
            if ((string) getenv('P4208_TEST_NO_MIGRATE') !== 'true') {
                Artisan::call('migrate:fresh', ['--force' => true]);
            }
            self::$migrado = true;
        }

        foreach (['expedicao_p4208_auditoria', 'expedicao_p4208_links', 'expedicao_p4209_flags', 'expedicao_p4209_configuracoes', 'positions', 'orders', 'drivers', 'companies'] as $tabela) {
            if (DB::getSchemaBuilder()->hasTable($tabela)) {
                DB::table($tabela)->delete();
            }
        }
        Cache::flush();
        config([
            'expedicao_p4208.origem_publica' => 'https://rastreio.exemplo.test',
            'expedicao_p4208.provas_publicas' => false,
            'expedicao_p4208.bff.secret' => self::SEGREDO_INTERNO,
            'expedicao_p4208.bff.secret_previous' => '',
            'expedicao_p4208.rate.secret' => str_repeat('r', 40),
            'expedicao_p4208.ip_hmac.secret' => str_repeat('i', 40),
            'expedicao_p4208.ip_hmac.secret_previous' => '',
            'expedicao.legal.controller_name' => 'Controlador Sintetico',
            'expedicao_p4208.rate.console.criacao_por_chave' => 1000,
            'expedicao_p4208.rate.console.criacao_por_org_h' => 2000,
            'expedicao_p4208.rate.console.leitura_por_chave' => 1000,
            'expedicao_p4208.rate.console.leitura_por_org' => 2000,
            'expedicao_p4208.rate.console.revogacao_por_chave' => 1000,
        ]);

        Route::middleware([StartSession::class])->prefix('__p4208')->group(function () {
            Route::get('/live', [RastreioController::class, 'live']);
            Route::get('/live/{pedido}/posicoes', [RastreioController::class, 'posicoes']);
            Route::post('/pedidos/{pedido}/links', [RastreioController::class, 'criarLink']);
            Route::get('/links', [RastreioController::class, 'listarLinks']);
            Route::delete('/links/{id}', [RastreioController::class, 'revogarLink']);
            Route::get('/auditoria', [RastreioController::class, 'auditoria']);
        });
        Route::prefix('__p4208pub')->group(function () {
            Route::post('/consultar', [PublicoController::class, 'consultar']);
            Route::post('/verificar-pin', [PublicoController::class, 'verificarPin']);
        });

        $this->semearEmpresas();
    }

    private function semearEmpresas(): void
    {
        foreach ([
            self::A => ['Transportadora A', ['branding' => ['nome' => 'Transportadora A', 'logo_url' => 'https://rastreio.exemplo.test/branding/logo-a.png', 'cor_primaria' => '#123456', 'rodape_legal' => 'Controlador sintetico A']]],
            self::B => ['Transportadora B', ['branding' => ['nome' => 'Transportadora B']]],
        ] as $uuid => [$nome, $options]) {
            DB::table('companies')->updateOrInsert(['uuid' => $uuid], [
                'name' => $nome, 'slug' => 'emp-'.substr($uuid, 0, 2), 'status' => 'active', 'currency' => 'BRL',
                'country' => 'BR', 'timezone' => 'America/Sao_Paulo', 'options' => json_encode($options),
                'created_at' => '2026-12-01 00:00:00', 'updated_at' => '2026-12-01 00:00:00',
            ]);
        }
        foreach ([self::MOT_A => self::A, self::MOT_B => self::B] as $uuid => $company) {
            DB::table('drivers')->updateOrInsert(['uuid' => $uuid], [
                'company_uuid' => $company, 'status' => 'available', 'online' => 1,
                'location' => DB::raw("ST_GeomFromText('POINT(-46.63 -23.55)', 4326, 'axis-order=long-lat')"),
                'created_at' => '2026-12-01 00:00:00', 'updated_at' => '2026-12-01 00:00:00',
            ]);
        }
    }

    private function habilitarFlag(string $company, bool $on = true): void
    {
        if ($on) {
            DB::table('expedicao_p4209_flags')->updateOrInsert(
                ['company_uuid' => $company, 'flag' => 'p4_2_08_rastreio'],
                ['habilitada' => true, 'atualizado_por_uuid' => null, 'created_at' => now(), 'updated_at' => now()]
            );
        } else {
            DB::table('expedicao_p4209_flags')->where('company_uuid', $company)->where('flag', 'p4_2_08_rastreio')->delete();
        }
        Cache::flush();
    }

    private function semearPedido(string $company, string $uuid, string $internal, string $publicId, string $status, ?string $motorista, ?string $dispatchedAt, string $createdAt = '2026-12-31 08:00:00'): void
    {
        DB::table('orders')->insert([
            'uuid' => $uuid, 'company_uuid' => $company, 'internal_id' => $internal, 'public_id' => $publicId,
            'status' => $status, 'driver_assigned_uuid' => $motorista,
            'dispatched_at' => $dispatchedAt, 'dispatched' => $dispatchedAt !== null,
            'notes' => 'NOTA-PII-CLIENTE', 'meta' => json_encode(['customer' => 'CLIENTE-PII', 'endereco' => 'RUA-PII-123']),
            'created_at' => $createdAt, 'updated_at' => $createdAt,
        ]);
    }

    private function semearPosicao(string $company, string $orderUuid, string $uuid, float $lat, float $lng, string $quando, ?float $heading = 135.0, ?float $speed = 42.0): void
    {
        DB::table('positions')->insert([
            'uuid' => $uuid, 'company_uuid' => $company, 'order_uuid' => $orderUuid,
            'coordinates' => DB::raw(sprintf("ST_GeomFromText('POINT(%F %F)', 4326, 'axis-order=long-lat')", $lng, $lat)),
            'heading' => $heading, 'speed' => $speed, 'created_at' => $quando, 'updated_at' => $quando,
        ]);
    }

    private function semearCenario(): void
    {
        $t = fn (int $minutosAtras) => now()->subMinutes($minutosAtras)->format('Y-m-d H:i:s');
        $disp = $t(30);
        $this->semearPedido(self::A, 'a0000000-0000-4000-8000-00000000a001', 'A-1001', 'PED-A-1001', 'dispatched', self::MOT_A, $disp, $t(60));
        $this->semearPedido(self::A, 'a0000000-0000-4000-8000-00000000a002', 'A-1002', 'PED-A-1002', 'started', self::MOT_A, $t(28), $t(60));
        $this->semearPedido(self::A, 'a0000000-0000-4000-8000-00000000a003', 'A-1003', 'PED-A-1003', 'completed', self::MOT_A, $t(40), $t(60));
        $this->semearPedido(self::A, 'a0000000-0000-4000-8000-00000000a004', 'A-1004', 'PED-A-1004', 'dispatched', self::MOT_A, $t(25), $t(60));
        $this->semearPedido(self::B, 'b0000000-0000-4000-8000-00000000b001', 'B-1001', 'PED-B-1001', 'dispatched', self::MOT_B, $t(30), $t(60));

        $this->semearPosicao(self::A, 'a0000000-0000-4000-8000-00000000a001', 'f0000000-0000-4000-8000-000000000001', -23.55000, -46.63000, $t(12));
        $this->semearPosicao(self::A, 'a0000000-0000-4000-8000-00000000a001', 'f0000000-0000-4000-8000-000000000002', -23.56000, -46.64000, $t(2));
        $this->semearPosicao(self::A, 'a0000000-0000-4000-8000-00000000a002', 'f0000000-0000-4000-8000-000000000003', -23.57000, -46.65000, $t(3));
        $this->semearPosicao(self::A, 'a0000000-0000-4000-8000-00000000a003', 'f0000000-0000-4000-8000-000000000004', -23.58000, -46.66000, $t(45));
        $this->semearPosicao(self::B, 'b0000000-0000-4000-8000-00000000b001', 'f0000000-0000-4000-8000-000000000005', -22.90000, -43.20000, $t(5));
    }

    private function chamar(string $metodo, string $uri, string $corpo = '', string $contentType = 'application/json', ?string $company = null, array $headers = []): \Illuminate\Testing\TestResponse
    {
        $server = ['CONTENT_TYPE' => $contentType, 'HTTP_ACCEPT' => 'application/json'];
        foreach ($headers as $k => $v) {
            $server['HTTP_'.strtoupper(str_replace('-', '_', $k))] = $v;
        }
        if ($company !== null) {
            return $this->withSession(['company' => $company])->call($metodo, $uri, [], [], [], $server, $corpo);
        }

        return $this->call($metodo, $uri, [], [], [], $server, $corpo);
    }

    /** @return array{id:string, token:string, url:string, numero:string} */
    private function criarLink(string $company, string $pedido, array $corpo = []): array
    {
        $r = $this->chamar('POST', '/__p4208/pedidos/'.$pedido.'/links', json_encode($corpo ?: ['validade_minutos' => 60]), 'application/json', $company);
        $r->assertStatus(201);

        return (array) $r->json('data');
    }

    private function chamarPublicoBruto(string $uri, string $body, string $contentType = 'application/json'): \Illuminate\Testing\TestResponse
    {
        $headers = [
            'X-Expedicao-P4208' => InternoAuth::headerValue(self::SEGREDO_INTERNO, 'POST', $uri, $body, time()),
        ];

        return $this->chamar('POST', $uri, $body, $contentType, null, $headers);
    }

    private function chamarPublicoAssinado(string $uri, array $corpo): \Illuminate\Testing\TestResponse
    {
        return $this->chamarPublicoBruto($uri, (string) json_encode($corpo));
    }

    private function consultarPublico(array $corpo): \Illuminate\Testing\TestResponse
    {
        return $this->chamarPublicoAssinado('/__p4208pub/consultar', $corpo);
    }

    private function verificarPin(array $corpo): \Illuminate\Testing\TestResponse
    {
        return $this->chamarPublicoAssinado('/__p4208pub/verificar-pin', $corpo);
    }

    private function assert404Uniforme(\Illuminate\Testing\TestResponse $r): void
    {
        $r->assertStatus(404);
        $this->assertSame(['error' => 'Rastreamento não encontrado.', 'codigo' => 'nao_encontrado'], $r->json());
        $this->assertSame('no-store, private', $r->headers->get('Cache-Control'));
        $this->assertSame('no-referrer', $r->headers->get('Referrer-Policy'));
        $this->assertSame('nosniff', $r->headers->get('X-Content-Type-Options'));
    }

    public function test_flag_desligada_por_padrao_desativa_console_e_publico(): void
    {
        $this->semearCenario();

        $r = $this->chamar('GET', '/__p4208/live', '', 'application/json', self::A);
        $r->assertStatus(404)->assertJsonPath('codigo', 'modulo_desativado');
        $this->assertSame('no-store, private', $r->headers->get('Cache-Control'));

        $r = $this->chamar('POST', '/__p4208/pedidos/A-1001/links', '{"validade_minutos":60}', 'application/json', self::A);
        $r->assertStatus(404)->assertJsonPath('codigo', 'modulo_desativado');

        $r = $this->consultarPublico(['numero' => 'A-1001', 'token' => str_repeat('t', 43)]);
        $this->assert404Uniforme($r);

        $this->habilitarFlag(self::A);
        $this->chamar('GET', '/__p4208/live', '', 'application/json', self::A)->assertOk();
        // B continua desligada.
        $this->chamar('GET', '/__p4208/live', '', 'application/json', self::B)->assertStatus(404)->assertJsonPath('codigo', 'modulo_desativado');
    }

    public function test_live_e_posicoes_so_em_rota_isolados_por_org_com_cursor_e_filtros(): void
    {
        $this->habilitarFlag(self::A);
        $this->habilitarFlag(self::B);
        $this->semearCenario();

        $r = $this->chamar('GET', '/__p4208/live', '', 'application/json', self::A);
        $r->assertOk();
        $itens = (array) $r->json('data');
        $numeros = array_map(fn ($i) => $i['pedido']['numero'], $itens);
        $this->assertContains('A-1001', $numeros);
        $this->assertContains('A-1002', $numeros);
        $this->assertContains('A-1004', $numeros);
        $this->assertNotContains('A-1003', $numeros, 'pedido concluído não aparece no live');
        $this->assertNotContains('B-1001', $numeros, 'pedido de outra org não vaza');
        $this->assertCount(3, $itens);
        foreach ($itens as $item) {
            $this->assertSame(self::MOT_A, $item['motorista']['uuid']);
            $this->assertSame('Motorista', $item['motorista']['nome']);
        }
        $a1001 = null;
        $a1004 = null;
        foreach ($itens as $item) {
            if ($item['pedido']['numero'] === 'A-1001') {
                $a1001 = $item;
            }
            if ($item['pedido']['numero'] === 'A-1004') {
                $a1004 = $item;
            }
        }
        $this->assertNotNull($a1001);
        $this->assertFalse($a1001['sem_posicao']);
        $this->assertEqualsWithDelta(-23.56, $a1001['posicao']['latitude'], 0.00001);
        $this->assertEqualsWithDelta(-46.64, $a1001['posicao']['longitude'], 0.00001);
        $this->assertEqualsWithDelta(135.0, $a1001['posicao']['direcao_graus'], 0.0001);
        $this->assertEqualsWithDelta(42.0, $a1001['posicao']['velocidade_kmh'], 0.0001);
        $this->assertArrayNotHasKey('uuid', $a1001['pedido']);
        $this->assertNotNull($a1004);
        $this->assertTrue($a1004['sem_posicao']);
        $this->assertNull($a1004['posicao']);

        // Cursor paginado sem repetir nem perder.
        $p1 = $this->chamar('GET', '/__p4208/live?limite=1', '', 'application/json', self::A);
        $p1->assertOk();
        $this->assertCount(1, (array) $p1->json('data'));
        $cursor1 = $p1->json('meta.proximo_cursor');
        $this->assertIsString($cursor1);
        $p2 = $this->chamar('GET', '/__p4208/live?limite=2&cursor='.urlencode($cursor1), '', 'application/json', self::A);
        $p2->assertOk();
        $this->assertCount(2, (array) $p2->json('data'));
        $todos = array_merge(array_column((array) $p1->json('data'), 'pedido'), array_column((array) $p2->json('data'), 'pedido'));
        $this->assertCount(3, array_unique(array_column($todos, 'numero')));
        $this->assertNull($p2->json('meta.proximo_cursor'));

        // Filtros e validação estrita.
        $rd = $this->chamar('GET', '/__p4208/live?status=dispatched', '', 'application/json', self::A);
        $rd->assertOk();
        $this->assertEqualsCanonicalizing(['A-1001', 'A-1004'], array_map(fn ($i) => $i['pedido']['numero'], (array) $rd->json('data')));
        foreach ([
            'status=completed',
            'status=dispatched,completed',
            'motorista=nao-uuid',
            'desde=2026-12-30',
            'desde=2026-12-31T10:00:00Z&ate=2026-12-30T10:00:00Z',
            'desde=2026-12-30T09:00:00Z&ate=2026-12-31T10:00:00Z',
            'limite=201',
            'limite=abc',
            'cursor=***',
            'campo_x=1',
        ] as $qs) {
            $err = $this->chamar('GET', '/__p4208/live?'.$qs, '', 'application/json', self::A);
            $err->assertStatus(422, $qs);
        }
        // Filtro motorista da própria org.
        $rm = $this->chamar('GET', '/__p4208/live?motorista='.self::MOT_A, '', 'application/json', self::A);
        $rm->assertOk();
        $this->assertCount(3, (array) $rm->json('data'));
        $rb = $this->chamar('GET', '/__p4208/live?motorista='.self::MOT_B, '', 'application/json', self::A);
        $rb->assertOk();
        $this->assertCount(0, (array) $rb->json('data'));

        // Posições: só do pedido da org e em rota.
        $rp = $this->chamar('GET', '/__p4208/live/A-1001/posicoes', '', 'application/json', self::A);
        $rp->assertOk();
        $this->assertSame('A-1001', $rp->json('data.pedido.numero'));
        $posicoes = (array) $rp->json('data.posicoes');
        $this->assertCount(2, $posicoes);
        $this->assertEqualsWithDelta(-23.56, $posicoes[0]['latitude'], 0.00001);
        $this->assertEqualsWithDelta(-46.64, $posicoes[0]['longitude'], 0.00001);
        $this->assertArrayNotHasKey('uuid', $posicoes[0]);
        $rp1 = $this->chamar('GET', '/__p4208/live/A-1001/posicoes?limite=1', '', 'application/json', self::A);
        $rp1->assertOk();
        $this->assertCount(1, (array) $rp1->json('data.posicoes'));
        $cursorPos = $rp1->json('meta.proximo_cursor');
        $rp2 = $this->chamar('GET', '/__p4208/live/A-1001/posicoes?limite=1&cursor='.urlencode((string) $cursorPos), '', 'application/json', self::A);
        $rp2->assertOk();
        $this->assertCount(1, (array) $rp2->json('data.posicoes'));
        $this->assertNotEquals($rp1->json('data.posicoes.0.capturada_em'), $rp2->json('data.posicoes.0.capturada_em'));

        $foraDeRota = $this->chamar('GET', '/__p4208/live/A-1003/posicoes', '', 'application/json', self::A);
        $cross = $this->chamar('GET', '/__p4208/live/B-1001/posicoes', '', 'application/json', self::A);
        $inexistente = $this->chamar('GET', '/__p4208/live/NAO-EXISTE/posicoes', '', 'application/json', self::A);
        foreach ([$foraDeRota, $cross, $inexistente] as $r404) {
            $r404->assertStatus(404);
            $this->assertSame(['error' => 'Pedido não encontrado.', 'codigo' => 'nao_encontrado'], $r404->json());
        }

        // Auditoria escopada à org.
        $aud = $this->chamar('GET', '/__p4208/auditoria?limite=200', '', 'application/json', self::A);
        $aud->assertOk();
        $this->assertGreaterThanOrEqual(3, $aud->json('meta.total'));
        foreach ((array) $aud->json('data') as $item) {
            $this->assertSame('live.consultado', $item['acao']);
        }
        $this->assertSame(0, (int) DB::table('expedicao_p4208_auditoria')->where('company_uuid', self::B)->count());
    }

    public function test_links_criacao_listagem_revogacao_limites_validacao_e_auditoria(): void
    {
        $this->habilitarFlag(self::A);
        $this->habilitarFlag(self::B);
        $this->semearCenario();

        $link = $this->criarLink(self::A, 'A-1001', ['validade_minutos' => 60]);
        $this->assertSame('A-1001', $link['numero']);
        $this->assertMatchesRegularExpression('#^https://rastreio\.exemplo\.test/public/tracking/A-1001\?token=[A-Za-z0-9_-]{43}$#', $link['url']);
        $this->assertSame(43, strlen($link['token']));
        $this->assertFalse($link['exigir_pin']);
        $this->assertFalse($link['expor_provas']);
        $this->assertNotNull($link['expira_em']);
        $row = DB::table('expedicao_p4208_links')->where('uuid', $link['id'])->first();
        $this->assertNotSame($link['token'], $row->token_hash);
        $this->assertSame(hash('sha256', $link['token']), $row->token_hash);
        $this->assertNull($row->pin_hash);

        // Até 3 ativos por pedido; 4º é 409 limite_de_links.
        $this->criarLink(self::A, 'A-1001');
        $this->criarLink(self::A, 'A-1001');
        $r = $this->chamar('POST', '/__p4208/pedidos/A-1001/links', '{"validade_minutos":60}', 'application/json', self::A);
        $r->assertStatus(409)->assertJsonPath('codigo', 'limite_de_links');

        // Fora de rota/outra org/validações.
        $this->chamar('POST', '/__p4208/pedidos/A-1003/links', '{"validade_minutos":60}', 'application/json', self::A)
            ->assertStatus(409)->assertJsonPath('codigo', 'pedido_fora_de_rota');
        $this->chamar('POST', '/__p4208/pedidos/B-1001/links', '{"validade_minutos":60}', 'application/json', self::A)
            ->assertStatus(404)->assertJsonPath('codigo', 'nao_encontrado');
        $this->chamar('POST', '/__p4208/pedidos/A-1002/links', '{"expor_provas":true}', 'application/json', self::A)
            ->assertStatus(422)->assertJsonPath('codigo', 'provas_desabilitadas');
        // C-05 (regra proposta): com provas habilitadas, expor_provas=true exige PIN.
        config(['expedicao_p4208.provas_publicas' => true]);
        $this->chamar('POST', '/__p4208/pedidos/A-1002/links', '{"expor_provas":true}', 'application/json', self::A)
            ->assertStatus(422)->assertJsonPath('codigo', 'payload_invalido');
        $this->chamar('POST', '/__p4208/pedidos/A-1002/links', '{"expor_provas":true,"exigir_pin":true,"pin":"123456"}', 'application/json', self::A)
            ->assertStatus(201);
        config(['expedicao_p4208.provas_publicas' => false]);
        $this->chamar('POST', '/__p4208/pedidos/A-1002/links', '{"campo_extra":1}', 'application/json', self::A)->assertStatus(422);
        $this->chamar('POST', '/__p4208/pedidos/A-1002/links', '{"validade_minutos":10}', 'application/json', self::A)->assertStatus(422);
        $this->chamar('POST', '/__p4208/pedidos/A-1002/links', '{"exigir_pin":true}', 'application/json', self::A)->assertStatus(422);
        $this->chamar('POST', '/__p4208/pedidos/A-1002/links', '{"exigir_pin":false,"pin":"123456"}', 'application/json', self::A)->assertStatus(422);
        $this->chamar('POST', '/__p4208/pedidos/A-1002/links', '{"exigir_pin":true,"pin":"12345"}', 'application/json', self::A)->assertStatus(422);
        $this->chamar('POST', '/__p4208/pedidos/A-1002/links', '[]', 'application/json', self::A)->assertStatus(422);
        $this->chamar('POST', '/__p4208/pedidos/A-1002/links', '{"validade_minutos":60}', 'text/plain', self::A)->assertStatus(415);
        $this->chamar('POST', '/__p4208/pedidos/A-1002/links', '{nao-json', 'application/json', self::A)->assertStatus(400);
        $grande = json_encode(['validade_minutos' => 60, 'x' => str_repeat('a', 17000)]);
        $this->chamar('POST', '/__p4208/pedidos/A-1002/links', (string) $grande, 'application/json', self::A)->assertStatus(413);

        // Origem pública ruim -> 503 fail-closed.
        config(['expedicao_p4208.origem_publica' => 'http://rastreio.exemplo.test']);
        $this->chamar('POST', '/__p4208/pedidos/A-1002/links', '{"validade_minutos":60}', 'application/json', self::A)
            ->assertStatus(503)->assertJsonPath('codigo', 'indisponivel');
        config(['expedicao_p4208.origem_publica' => 'https://rastreio.exemplo.test']);

        // Listagem sem token/PIN/hash.
        $rl = $this->chamar('GET', '/__p4208/links?status=ativo&pedido=A-1001', '', 'application/json', self::A);
        $rl->assertOk();
        $this->assertCount(3, (array) $rl->json('data'));
        $corpoLista = (string) $rl->getContent();
        $this->assertStringNotContainsString($link['token'], $corpoLista);
        $this->assertStringNotContainsString($row->token_hash, $corpoLista);
        $this->assertStringNotContainsString('pin_hash', $corpoLista);
        $this->assertStringNotContainsString('token_hash', $corpoLista);
        $this->chamar('GET', '/__p4208/links?status=invalido', '', 'application/json', self::A)->assertStatus(422);
        $this->chamar('GET', '/__p4208/links?pedido=B-1001', '', 'application/json', self::A)->assertOk()->assertJsonCount(0, 'data');

        // Revogação idempotente e isolada por org.
        $this->chamar('DELETE', '/__p4208/links/'.$link['id'], '', 'application/json', self::A)->assertStatus(204);
        $this->chamar('DELETE', '/__p4208/links/'.$link['id'], '', 'application/json', self::A)->assertStatus(204);
        $this->chamar('DELETE', '/__p4208/links/00000000-0000-4000-8000-000000000000', '', 'application/json', self::A)->assertStatus(404);
        $linkB = $this->criarLink(self::B, 'B-1001');
        $this->chamar('DELETE', '/__p4208/links/'.$linkB['id'], '', 'application/json', self::A)->assertStatus(404);
        $rl2 = $this->chamar('GET', '/__p4208/links?status=revogado', '', 'application/json', self::A);
        $rl2->assertOk();
        $this->assertCount(1, (array) $rl2->json('data'));
        $rl3 = $this->chamar('GET', '/__p4208/links?status=ativo&pedido=A-1001', '', 'application/json', self::A);
        $this->assertCount(2, (array) $rl3->json('data'));

        // Auditoria: ações e nenhum segredo; org B não vê auditoria de A.
        $aud = $this->chamar('GET', '/__p4208/auditoria?limite=200', '', 'application/json', self::A);
        $aud->assertOk();
        $texto = (string) $aud->getContent();
        $this->assertStringNotContainsString($link['token'], $texto);
        $this->assertStringNotContainsString($row->token_hash, $texto);
        $this->assertStringNotContainsString('pin_hash', $texto);
        $acoes = array_unique(array_column((array) $aud->json('data'), 'acao'));
        $this->assertContains('link.criado', $acoes);
        $this->assertContains('link.revogado', $acoes);
        $audB = $this->chamar('GET', '/__p4208/auditoria', '', 'application/json', self::B);
        $audB->assertOk();
        foreach ((array) $audB->json('data') as $item) {
            $this->assertStringNotContainsString($link['id'], json_encode($item));
        }
    }

    public function test_publico_consultar_allowlist_sem_pii_uniforme_e_expiracao(): void
    {
        $this->habilitarFlag(self::A);
        $this->semearCenario();
        $link = $this->criarLink(self::A, 'A-1001');

        $r = $this->consultarPublico(['numero' => 'A-1001', 'token' => $link['token'], 'ip_hmac' => str_repeat('a', 32), 'ip_key_id' => 'k1']);
        $r->assertOk();
        $this->assertSame('no-store, private', $r->headers->get('Cache-Control'));
        $this->assertSame('no-referrer', $r->headers->get('Referrer-Policy'));
        $this->assertSame('nosniff', $r->headers->get('X-Content-Type-Options'));
        $dados = (array) $r->json('data');
        $this->assertSame(['numero', 'status', 'status_rotulo', 'atualizado_em', 'em_rota', 'expira_em', 'janela', 'instrucoes', 'eventos', 'provas', 'marca'], array_keys($dados));
        $this->assertSame('A-1001', $dados['numero']);
        $this->assertSame('em_rota', $dados['status']);
        $this->assertTrue($dados['em_rota']);
        $this->assertSame('Em rota', $dados['status_rotulo']);
        $this->assertSame('entrega_em_rota', $dados['instrucoes'][0]['codigo']);
        $this->assertSame([], $dados['provas']);
        $this->assertNotEmpty($dados['eventos']);
        foreach ($dados['eventos'] as $evento) {
            $this->assertSame(['descricao', 'criado_em'], array_keys($evento));
        }
        $this->assertSame('Transportadora A', $dados['marca']['nome']);
        $this->assertSame('https://rastreio.exemplo.test/branding/logo-a.png', $dados['marca']['logo_url']);
        $this->assertSame('#123456', $dados['marca']['cor_primaria']);
        $this->assertSame('Controlador sintetico A', $dados['marca']['rodape_legal']);

        $corpo = (string) $r->getContent();
        foreach (['NOTA-PII', 'CLIENTE-PII', 'RUA-PII', 'a0000000-0000-4000-8000-00000000a001', self::A, self::MOT_A, $link['token'], 'token_hash', 'pin_hash', 'latitude', 'longitude', 'Fleetbase', 'fleetbase'] as $proibido) {
            $this->assertStringNotContainsString($proibido, $corpo, "público vazou {$proibido}");
        }
        $this->assertSame(1, (int) DB::table('expedicao_p4208_links')->where('uuid', $link['id'])->value('consultas'));
        $this->assertNotNull(DB::table('expedicao_p4208_links')->where('uuid', $link['id'])->value('ultima_consulta_em'));

        // C-05: logo de terceiro sem allowlist -> null; rodape_legal sem HTML; allowlist aceita.
        DB::table('companies')->where('uuid', self::A)->update(['options' => json_encode(['branding' => [
            'nome' => 'Transportadora A', 'logo_url' => 'https://cdn.terceiro.test/logo.png',
            'cor_primaria' => '#123456', 'rodape_legal' => '<b>Controlador</b> <script>x()</script>A',
        ]])]);
        $rExt = $this->consultarPublico(['numero' => 'A-1001', 'token' => $link['token']]);
        $rExt->assertOk();
        $this->assertNull($rExt->json('data.marca.logo_url'), 'logo de terceiro sem allowlist deve ser descartado');
        $this->assertSame('Controlador A', $rExt->json('data.marca.rodape_legal'));
        $this->assertStringNotContainsString('<', (string) $rExt->json('data.marca.rodape_legal'));
        config(['expedicao_p4208.marca.logo_hosts' => ['cdn.terceiro.test']]);
        $rAllow = $this->consultarPublico(['numero' => 'A-1001', 'token' => $link['token']]);
        $rAllow->assertOk();
        $this->assertSame('https://cdn.terceiro.test/logo.png', $rAllow->json('data.marca.logo_url'));
        config(['expedicao_p4208.marca.logo_hosts' => []]);

        // 404 uniforme: token errado, número errado, revogado, expirado, flag off.
        $errados = [
            $this->consultarPublico(['numero' => 'A-1001', 'token' => str_repeat('x', 43)]),
            $this->consultarPublico(['numero' => 'A-1002', 'token' => $link['token']]),
        ];
        $this->chamar('DELETE', '/__p4208/links/'.$link['id'], '', 'application/json', self::A)->assertStatus(204);
        $errados[] = $this->consultarPublico(['numero' => 'A-1001', 'token' => $link['token']]);
        $linkExp = $this->criarLink(self::A, 'A-1002');
        DB::table('expedicao_p4208_links')->where('uuid', $linkExp['id'])->update(['expira_em' => '2026-01-01 00:00:00']);
        Cache::flush();
        $errados[] = $this->consultarPublico(['numero' => 'A-1002', 'token' => $linkExp['token']]);
        $this->habilitarFlag(self::A, false);
        $linkFlag = null;
        $this->habilitarFlag(self::A, true);
        $linkFlag = $this->criarLink(self::A, 'A-1002');
        $this->habilitarFlag(self::A, false);
        $errados[] = $this->consultarPublico(['numero' => 'A-1002', 'token' => $linkFlag['token']]);
        $this->habilitarFlag(self::A, true);
        $corpos = [];
        foreach ($errados as $e) {
            $this->assert404Uniforme($e);
            $corpos[] = (string) $e->getContent();
        }
        $this->assertCount(1, array_unique($corpos), 'todas as negações públicas devem ser indistinguíveis');

        // Contrato JSON fail-closed.
        $this->chamarPublicoBruto('/__p4208pub/consultar', '{"numero":"A-1001"}')->assertStatus(422);
        $this->consultarPublico(['numero' => 'A-1001', 'token' => $link['token'], 'extra' => 1])->assertStatus(422);
        $this->chamarPublicoBruto('/__p4208pub/consultar', '{"numero":"A-1001","token":"x"}', 'text/plain')->assertStatus(415);
        $grande = json_encode(['numero' => 'A-1001', 'token' => str_repeat('x', 5000)]);
        $this->chamarPublicoBruto('/__p4208pub/consultar', (string) $grande)->assertStatus(413);
        $this->chamarPublicoBruto('/__p4208pub/consultar', '{x')->assertStatus(400);

        // Auditoria pública sem token/PII.
        $aud = DB::table('expedicao_p4208_auditoria')->where('company_uuid', self::A)->where('acao', 'publico.consultado')->get();
        $this->assertGreaterThanOrEqual(1, $aud->count());
        $this->assertStringNotContainsString($link['token'], json_encode($aud));
    }

    public function test_publico_pin_comprovante_e_rate_limit(): void
    {
        $this->habilitarFlag(self::A);
        $this->semearCenario();
        $link = $this->criarLink(self::A, 'A-1002', ['validade_minutos' => 60, 'exigir_pin' => true, 'pin' => '123456']);
        $this->assertTrue($link['exigir_pin']);
        $row = DB::table('expedicao_p4208_links')->where('uuid', $link['id'])->first();
        $this->assertStringStartsWith('$2y$12$', (string) $row->pin_hash);
        $this->assertStringNotContainsString('123456', (string) $row->pin_hash);

        $this->assert404Uniforme($this->consultarPublico(['numero' => 'A-1002', 'token' => $link['token']]));
        $this->assert404Uniforme($this->consultarPublico(['numero' => 'A-1002', 'token' => $link['token'], 'pin' => '000000']));
        $this->assert404Uniforme($this->verificarPin(['numero' => 'A-1002', 'token' => $link['token'], 'pin' => '000000']));
        // C-03: PIN ausente/malformado com token de link que exige PIN -> 404 uniforme.
        $this->assert404Uniforme($this->verificarPin(['numero' => 'A-1002', 'token' => $link['token']]));
        $this->assert404Uniforme($this->verificarPin(['numero' => 'A-1002', 'token' => $link['token'], 'pin' => 123]));
        $this->assert404Uniforme($this->verificarPin(['numero' => 'A-1002', 'token' => $link['token'], 'pin' => ['x']]));
        $this->assert404Uniforme($this->consultarPublico(['numero' => 'A-1002', 'token' => $link['token'], 'pin' => 123]));
        $this->assert404Uniforme($this->consultarPublico(['numero' => 'A-1002', 'token' => $link['token'], 'comprovante_pin' => ['x']]));
        $this->verificarPin(['numero' => 'A-1002', 'token' => $link['token'], 'pin' => '123456', 'extra' => 1])->assertStatus(422);

        $rp = $this->verificarPin(['numero' => 'A-1002', 'token' => $link['token'], 'pin' => '123456', 'ip_hmac' => str_repeat('b', 32)]);
        $rp->assertOk();
        $comprovante = (string) $rp->json('data.comprovante_pin');
        $this->assertSame(43, strlen($comprovante));
        $this->assertNotNull($rp->json('data.expira_em'));

        $this->consultarPublico(['numero' => 'A-1002', 'token' => $link['token'], 'comprovante_pin' => $comprovante])->assertOk();
        $this->consultarPublico(['numero' => 'A-1002', 'token' => $link['token'], 'pin' => '123456'])->assertOk();
        $this->assert404Uniforme($this->consultarPublico(['numero' => 'A-1002', 'token' => $link['token'], 'pin' => 'abc']));
        $this->assert404Uniforme($this->consultarPublico(['numero' => 'A-1002', 'token' => $link['token'], 'pin' => '12345']));
        $this->assert404Uniforme($this->consultarPublico(['numero' => 'A-1002', 'token' => $link['token'], 'comprovante_pin' => str_repeat('x', 43)]));

        // Rate limit público (2ª camada) por token: 3ª consulta na janela -> 429 + Retry-After.
        $link2 = $this->criarLink(self::A, 'A-1001');
        config(['expedicao_p4208.rate.publico.token' => 2, 'expedicao_p4208.rate.publico.numero' => 100, 'expedicao_p4208.rate.publico.ip' => 100, 'expedicao_p4208.rate.publico.global' => 1000]);
        Cache::flush();
        $this->consultarPublico(['numero' => 'A-1001', 'token' => $link2['token']])->assertOk();
        $this->consultarPublico(['numero' => 'A-1001', 'token' => $link2['token']])->assertOk();
        $r429 = $this->consultarPublico(['numero' => 'A-1001', 'token' => $link2['token']]);
        $r429->assertStatus(429)->assertJsonPath('codigo', 'muitas_requisicoes');
        $this->assertNotNull($r429->headers->get('Retry-After'));
        $this->assertGreaterThanOrEqual(1, (int) $r429->headers->get('Retry-After'));

        // PIN: 11ª tentativa na janela -> 429 mesmo com PIN correto.
        config(['expedicao_p4208.rate.publico.token' => 1000, 'expedicao_p4208.rate.publico.numero' => 1000, 'expedicao_p4208.rate.publico.ip' => 1000, 'expedicao_p4208.rate.publico.global' => 5000]);
        Cache::flush();
        for ($i = 0; $i < 10; $i++) {
            $this->assert404Uniforme($this->verificarPin(['numero' => 'A-1002', 'token' => $link['token'], 'pin' => '000000']));
        }
        $bloqueado = $this->verificarPin(['numero' => 'A-1002', 'token' => $link['token'], 'pin' => '123456']);
        $bloqueado->assertStatus(429)->assertJsonPath('codigo', 'muitas_requisicoes');
        $this->assertNotNull($bloqueado->headers->get('Retry-After'));
    }

    public function test_cache_nao_compartilhado_falha_fechado_503(): void
    {
        $this->habilitarFlag(self::A);
        $this->semearCenario();
        $link = $this->criarLink(self::A, 'A-1001');
        config(['cache.default' => 'file']);
        $r = $this->consultarPublico(['numero' => 'A-1001', 'token' => $link['token']]);
        $r->assertStatus(503)->assertJsonPath('codigo', 'indisponivel');
        $r2 = $this->verificarPin(['numero' => 'A-1001', 'token' => $link['token'], 'pin' => '123456']);
        $r2->assertStatus(503)->assertJsonPath('codigo', 'indisponivel');
        // Sem cache compartilhado o anti-replay do HMAC interno também falha fechado (503).
        $body = (string) json_encode(['numero' => 'A-1001', 'token' => $link['token']]);
        $uri = '/__p4208pub/consultar';
        $r3 = $this->chamar('POST', $uri, $body, 'application/json', null, ['X-Expedicao-P4208' => InternoAuth::headerValue(self::SEGREDO_INTERNO, 'POST', $uri, $body, time())]);
        $r3->assertStatus(503)->assertJsonPath('codigo', 'indisponivel');
        config(['cache.default' => 'array']);
        $this->consultarPublico(['numero' => 'A-1001', 'token' => $link['token']])->assertOk();
    }

    public function test_auditoria_append_only_no_banco(): void
    {
        $this->habilitarFlag(self::A);
        $this->semearCenario();
        $this->criarLink(self::A, 'A-1001');
        $modelo = AuditoriaRastreio::query()->firstOrFail();
        try {
            $modelo->delete();
            $this->fail('delete de auditoria deveria lançar LogicException');
        } catch (\LogicException $e) {
            $this->assertStringContainsString('append-only', $e->getMessage());
        }
        $link = LinkRastreio::query()->firstOrFail();
        $this->assertFalse($link->ativo(now()->addYears(10)));
        $this->assertTrue($link->ativo());
    }
}
