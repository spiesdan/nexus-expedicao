<?php

namespace Tests\Feature;

use App\Http\Controllers\Expedicao\P4204\TurnosController;
use App\Models\Expedicao\P4204\Auditoria;
use App\Support\Expedicao\P4204\AutenticacaoInterna;
use App\Support\Expedicao\P4204\Idempotencia;
use Fleetbase\Models\User;
use Fleetbase\Support\Auth;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Fleetbase\Http\Middleware\EnsureFleetbaseConfigured;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * P4.2-04 em MySQL 8.4 limpo (job seed-mysql; G2_MYSQL_TEST=true): flag
 * default false/404 constante, HMAC+ator+nonce, idempotência (replay/
 * conflito/precedência OBS-1/liberação 4xx), turnos/jornadas/intervalos,
 * disponibilidade/afastamentos, horas com recorte de janela, auditoria
 * append-only + trigger, isolamento A↔B e PII fora de auditoria/log.
 */
class ExpedicaoP4204MysqlTest extends TestCase
{
    private const A = '0a000000-0000-4000-8000-000000000001';
    private const B = '0b000000-0000-4000-8000-000000000002';
    private const MOT_A = 'd0000000-0000-4000-8000-0000000000a1';
    private const MOT_B = 'd0000000-0000-4000-8000-0000000000b1';
    private const ATOR = 'usuario:0a000000-0000-4000-8000-0000000000f1';
    private const SEGREDO = 'segredo-p4204-sintetico-0123456789abcdef';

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
            Artisan::call('migrate:fresh', ['--force' => true]);
            self::$migrado = true;
        }
        foreach (['expedicao_p4204_auditoria', 'expedicao_p4204_idempotencia', 'expedicao_p4204_ausencias', 'expedicao_p4204_disponibilidade', 'expedicao_p4204_intervalos', 'expedicao_p4204_jornadas', 'expedicao_p4204_turnos', 'expedicao_p4209_flags', 'expedicao_p4209_configuracoes', 'drivers', 'companies'] as $tabela) {
            if (!DB::getSchemaBuilder()->hasTable($tabela)) {
                continue;
            }
            // auditoria é append-only: trigger BEFORE DELETE (45000) impede DELETE;
            // TRUNCATE não dispara trigger e preserva a trigger para o teste.
            if ($tabela === 'expedicao_p4204_auditoria' && DB::getDriverName() === 'mysql') {
                DB::table($tabela)->truncate();
                continue;
            }
            DB::table($tabela)->delete();
        }
        Cache::flush();
        config([
            'expedicao_p4204.bff.secret' => self::SEGREDO,
            'expedicao_p4204.bff.secret_previous' => '',
            'expedicao_p4204.rate.secret' => str_repeat('r', 40),
            'expedicao_p4204.fuso_horario_default' => 'America/Sao_Paulo',
            'expedicao_p4204.rate.leitura_por_chave' => 1000,
            'expedicao_p4204.rate.leitura_por_org' => 2000,
            'expedicao_p4204.rate.escrita_por_chave' => 1000,
            'expedicao_p4204.rate.escrita_por_org' => 2000,
        ]);

        Route::middleware([StartSession::class])->prefix('__p4204')->group(function () {
            Route::get('/expedicao/turnos', [TurnosController::class, 'listarTurnos']);
            Route::post('/expedicao/turnos', [TurnosController::class, 'criarTurno']);
            Route::get('/expedicao/turnos/auditoria', [TurnosController::class, 'auditoria']);
            Route::get('/expedicao/turnos/horas', [TurnosController::class, 'horas']);
            Route::get('/expedicao/turnos/intervalos', [TurnosController::class, 'listarIntervalos']);
            Route::post('/expedicao/turnos/intervalos', [TurnosController::class, 'criarIntervalo']);
            Route::patch('/expedicao/turnos/intervalos/{id}', [TurnosController::class, 'editarIntervalo']);
            Route::delete('/expedicao/turnos/intervalos/{id}', [TurnosController::class, 'cancelarIntervalo']);
            Route::get('/expedicao/turnos/jornadas', [TurnosController::class, 'listarJornadas']);
            Route::post('/expedicao/turnos/jornadas', [TurnosController::class, 'criarJornada']);
            Route::patch('/expedicao/turnos/jornadas/{id}', [TurnosController::class, 'editarJornada']);
            Route::get('/expedicao/turnos/disponibilidade', [TurnosController::class, 'listarDisponibilidade']);
            Route::put('/expedicao/turnos/disponibilidade/{motorista}', [TurnosController::class, 'putDisponibilidade']);
            Route::post('/expedicao/turnos/disponibilidade/{motorista}/aprovar', [TurnosController::class, 'aprovarDisponibilidade']);
            Route::post('/expedicao/turnos/disponibilidade/{motorista}/recusar', [TurnosController::class, 'recusarDisponibilidade']);
            Route::get('/expedicao/turnos/ausencias', [TurnosController::class, 'listarAusencias']);
            Route::post('/expedicao/turnos/ausencias', [TurnosController::class, 'criarAusencia']);
            Route::post('/expedicao/turnos/ausencias/{id}/aprovar', [TurnosController::class, 'aprovarAusencia']);
            Route::post('/expedicao/turnos/ausencias/{id}/recusar', [TurnosController::class, 'recusarAusencia']);
            Route::delete('/expedicao/turnos/ausencias/{id}', [TurnosController::class, 'cancelarAusencia']);
            Route::get('/expedicao/turnos/{id}', [TurnosController::class, 'obterTurno']);
            Route::patch('/expedicao/turnos/{id}', [TurnosController::class, 'editarTurno']);
            Route::post('/expedicao/turnos/{id}/publicar', [TurnosController::class, 'publicarTurno']);
            Route::post('/expedicao/turnos/{id}/cancelar', [TurnosController::class, 'cancelarTurno']);
        });
        $this->semear();
    }

    private function semear(): void
    {
        foreach ([self::A => 'Transportadora A', self::B => 'Transportadora B'] as $uuid => $nome) {
            DB::table('companies')->updateOrInsert(['uuid' => $uuid], [
                'name' => $nome, 'slug' => 'emp-'.substr($uuid, 0, 2), 'status' => 'active', 'currency' => 'BRL',
                'country' => 'BR', 'timezone' => 'America/Sao_Paulo', 'options' => json_encode([]),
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
        $this->flag(self::A, true);
        $this->flag(self::B, false);
    }

    private function flag(string $company, bool $on): void
    {
        if ($on) {
            DB::table('expedicao_p4209_flags')->updateOrInsert(
                ['company_uuid' => $company, 'flag' => 'p4_2_04_turnos'],
                ['habilitada' => true, 'atualizado_por_uuid' => null, 'created_at' => now(), 'updated_at' => now()]
            );
        } else {
            DB::table('expedicao_p4209_flags')->where('company_uuid', $company)->where('flag', 'p4_2_04_turnos')->delete();
        }
        Cache::flush();
    }

    /**
     * Chamada assinada de console. $corpo null = sem corpo (GET/DELETE/ação);
     * array = JSON; string = raw (para JSON inválido).
     */
    private function chamar(string $company, string $metodo, string $uri, array|string|null $corpo = null, ?string $idem = null, ?string $ator = self::ATOR, ?string $secret = self::SEGREDO, ?int $ts = null, ?string $nonce = null): \Illuminate\Testing\TestResponse
    {
        $raw = is_array($corpo) ? (string) json_encode($corpo, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : (string) ($corpo ?? '');
        $target = '/__p4204'.$uri;
        $server = ['HTTP_ACCEPT' => 'application/json'];
        if ($corpo !== null) {
            $server['CONTENT_TYPE'] = 'application/json';
        }
        if ($ator !== null && $secret !== null) {
            $server['HTTP_X_EXPEDICAO_P4204'] = AutenticacaoInterna::headerValue($secret, $metodo, $target, $raw, $ts ?? time(), $ator, $nonce);
            $server['HTTP_X_EXPEDICAO_P4204_ATOR'] = $ator;
        }
        if ($idem !== null) {
            $server['HTTP_IDEMPOTENCY_KEY'] = $idem;
        }

        return $this->withSession(['company' => $company, 'api_credential' => 'cred-'.$company])->call($metodo, $target, [], [], [], $server, $raw);
    }

    private function turnoBody(string $inicio, string $fim, array $extra = []): array
    {
        return ['motorista_id' => self::MOT_A, 'inicio_em' => $inicio, 'fim_em' => $fim] + $extra;
    }

    public function test_flag_off_404_constante_sem_hmac_e_flag_on_401(): void
    {
        $r1 = $this->chamar(self::B, 'GET', '/expedicao/turnos', null, null, null, null);
        $r1->assertStatus(404);
        $this->assertSame(['error' => 'Módulo desativado para a organização.', 'codigo' => 'modulo_desativado'], $r1->json());
        $r2 = $this->chamar(self::B, 'GET', '/expedicao/turnos/00000000-0000-4000-8000-00000000dead', null, null, null, null);
        $this->assertSame($r1->getContent(), $r2->getContent(), 'flag-off deve ser constante para qualquer id/rota');
        $this->assertSame('no-store, private', $r1->headers->get('Cache-Control'));
        $this->assertSame('nosniff', $r1->headers->get('X-Content-Type-Options'));
        $this->assertSame('no-referrer', $r1->headers->get('Referrer-Policy'));
        $this->assertNotEmpty($r1->headers->get('X-Request-Id'));

        // flag on sem HMAC / ator ausente / segredo errado -> 401 uniforme
        $a = $this->chamar(self::A, 'GET', '/expedicao/turnos', null, null, null, null);
        $a->assertStatus(401);
        $this->assertSame(['error' => 'Não autorizado.', 'codigo' => 'nao_autorizado'], $a->json());
        $b = $this->chamar(self::A, 'GET', '/expedicao/turnos', null, null, null, str_repeat('x', 40));
        $b->assertStatus(401);
        $c = $this->chamar(self::A, 'GET', '/expedicao/turnos', null, null, 'usuario:nao-uuid');
        $c->assertStatus(401);
        // segredo anterior aceito só para verificação (rotação)
        config(['expedicao_p4204.bff.secret_previous' => str_repeat('p', 40)]);
        $d = $this->chamar(self::A, 'GET', '/expedicao/turnos', null, null, self::ATOR, str_repeat('p', 40));
        $d->assertOk();
        // nonce repetido -> 401
        $h1 = $this->chamar(self::A, 'GET', '/expedicao/turnos', null, null, self::ATOR, self::SEGREDO, time(), 'nonce-sintetico-fixo-1');
        $h1->assertOk();
        $h2 = $this->chamar(self::A, 'GET', '/expedicao/turnos', null, null, self::ATOR, self::SEGREDO, time(), 'nonce-sintetico-fixo-1');
        $h2->assertStatus(401);
    }

    public function test_turno_ciclo_idempotencia_e_precedencia(): void
    {
        $corpo = $this->turnoBody('2027-01-05T12:00:00Z', '2027-01-05T20:00:00Z', ['titulo' => 'Turno manhã', 'notas' => 'PII_MARKER-notas']);
        $r1 = $this->chamar(self::A, 'POST', '/expedicao/turnos', $corpo, 'idem-turno-0001');
        $r1->assertStatus(201);
        $t = $r1->json('data');
        $this->assertSame('agendado', $t['status']);
        $this->assertSame('upcoming', $t['state']);
        $this->assertSame(1, $t['versao']);
        $uuid = $t['id'];
        $this->assertSame('console', DB::table('expedicao_p4204_turnos')->where('company_uuid', self::A)->where('uuid', $uuid)->value('criado_por_tipo'));

        // replay mesma chave/corpo -> mesma resposta + Idempotency-Replayed
        $r2 = $this->chamar(self::A, 'POST', '/expedicao/turnos', $corpo, 'idem-turno-0001');
        $r2->assertStatus(201);
        $this->assertSame($uuid, $r2->json('data.id'));
        $this->assertSame('true', $r2->headers->get('Idempotency-Replayed'));
        $this->assertSame(1, DB::table('expedicao_p4204_turnos')->where('uuid', $uuid)->count());
        $this->assertSame(1, DB::table('expedicao_p4204_auditoria')->where('acao', 'turno.criado')->count());

        // mesma chave com corpo diferente -> 409 conflito
        $r3 = $this->chamar(self::A, 'POST', '/expedicao/turnos', $this->turnoBody('2027-01-06T12:00:00Z', '2027-01-06T20:00:00Z'), 'idem-turno-0001');
        $r3->assertStatus(409);
        $this->assertSame('idempotency_conflito', $r3->json('codigo'));

        // mesma chave em outra rota -> 409 conflito
        $r3b = $this->chamar(self::A, 'POST', '/expedicao/turnos/'.$uuid.'/publicar', null, 'idem-turno-0001');
        $r3b->assertStatus(409);
        $this->assertSame('idempotency_conflito', $r3b->json('codigo'));

        // chave em andamento idêntica -> em_andamento; divergente -> conflito (precedência OBS-1)
        $raw = (string) json_encode($this->turnoBody('2027-01-07T12:00:00Z', '2027-01-07T20:00:00Z'), JSON_UNESCAPED_SLASHES);
        DB::table('expedicao_p4204_idempotencia')->insert([
            'company_uuid' => self::A, 'key_hash' => hash('sha256', 'idem-andamento-1'), 'metodo' => 'POST',
            'caminho' => '/__p4204/expedicao/turnos', 'hash_corpo' => hash('sha256', $raw), 'estado' => 'em_andamento',
            'criado_em' => gmdate('Y-m-d H:i:s'), 'expira_em' => gmdate('Y-m-d H:i:s', time() + 3600),
        ]);
        $e1 = $this->chamar(self::A, 'POST', '/expedicao/turnos', json_decode($raw, true), 'idem-andamento-1');
        $e1->assertStatus(409);
        $this->assertSame('idempotency_em_andamento', $e1->json('codigo'));
        $e2 = $this->chamar(self::A, 'POST', '/expedicao/turnos', $this->turnoBody('2027-01-08T12:00:00Z', '2027-01-08T20:00:00Z'), 'idem-andamento-1');
        $e2->assertStatus(409);
        $this->assertSame('idempotency_conflito', $e2->json('codigo'));

        // 4xx libera a chave: payload inválido com key K -> 422; retry válido com mesma K -> 201
        $bad = $this->chamar(self::A, 'POST', '/expedicao/turnos', ['motorista_id' => self::MOT_A], 'idem-libera-01');
        $bad->assertStatus(422);
        $good = $this->chamar(self::A, 'POST', '/expedicao/turnos', $this->turnoBody('2027-01-09T12:00:00Z', '2027-01-09T20:00:00Z'), 'idem-libera-01');
        $good->assertStatus(201);

        // sobreposição -> 409
        $sobre = $this->chamar(self::A, 'POST', '/expedicao/turnos', $this->turnoBody('2027-01-05T18:00:00Z', '2027-01-05T22:00:00Z'), 'idem-sobre-001');
        $sobre->assertStatus(409);
        $this->assertSame('turno_sobreposto', $sobre->json('codigo'));

        // publicar: incrementa versao; segundo publicar é no-op 200 sem nova auditoria
        $pub = $this->chamar(self::A, 'POST', '/expedicao/turnos/'.$uuid.'/publicar', null, 'idem-pub-0001');
        $pub->assertOk();
        $this->assertSame(2, $pub->json('data.versao'));
        $this->assertNotNull($pub->json('data.publicado_em'));
        $audPub = DB::table('expedicao_p4204_auditoria')->where('acao', 'turno.publicado')->count();
        $pub2 = $this->chamar(self::A, 'POST', '/expedicao/turnos/'.$uuid.'/publicar', null, 'idem-pub-0002');
        $pub2->assertOk();
        $this->assertSame(2, $pub2->json('data.versao'));
        $this->assertSame($audPub, DB::table('expedicao_p4204_auditoria')->where('acao', 'turno.publicado')->count());

        // PATCH: versao errada -> 409; certa edita e preserva de_* em múltiplas edições
        $cas = $this->chamar(self::A, 'PATCH', '/expedicao/turnos/'.$uuid, ['versao' => 1, 'titulo' => 'x'], 'idem-patch-01');
        $cas->assertStatus(409);
        $this->assertSame('conflito_de_versao', $cas->json('codigo'));
        $p1 = $this->chamar(self::A, 'PATCH', '/expedicao/turnos/'.$uuid, ['versao' => 2, 'titulo' => 'Turno A'], 'idem-patch-02');
        $p1->assertOk();
        $this->assertSame(3, $p1->json('data.versao'));
        $this->assertSame('Turno A', $p1->json('data.titulo'));
        $p2 = $this->chamar(self::A, 'PATCH', '/expedicao/turnos/'.$uuid, ['versao' => 3, 'inicio_em' => '2027-01-05T13:00:00Z'], 'idem-patch-03');
        $p2->assertOk();
        $alt = $p2->json('data.alteracao_pendente');
        $this->assertSame('2027-01-05T12:00:00Z', $alt['de_inicio_em']);
        $this->assertSame('2027-01-05T20:00:00Z', $alt['de_fim_em']);
        $this->assertSame('agendado', $alt['de_status']);
        $p3 = $this->chamar(self::A, 'PATCH', '/expedicao/turnos/'.$uuid, ['versao' => 4, 'fim_em' => '2027-01-05T21:00:00Z'], 'idem-patch-04');
        $p3->assertOk();
        $alt2 = $p3->json('data.alteracao_pendente');
        $this->assertSame('2027-01-05T12:00:00Z', $alt2['de_inicio_em'], 'de_* preserva o valor do último publicado_em');

        // timeout/cancelar: terminal -> 409 transicao_invalida
        $c1 = $this->chamar(self::A, 'POST', '/expedicao/turnos/'.$uuid.'/cancelar', ['motivo' => 'PII_MARKER-cancelar'], 'idem-canc-001');
        $c1->assertOk();
        $this->assertSame('cancelado', $c1->json('data.status'));
        $this->assertSame('cancelled', $c1->json('data.state'));
        $c2 = $this->chamar(self::A, 'POST', '/expedicao/turnos/'.$uuid.'/cancelar', null, 'idem-canc-002');
        $c2->assertStatus(409);
        $this->assertSame('transicao_invalida', $c2->json('codigo'));

        // corpo em GET -> 400 invalid_request; id malformado no path -> 404 sem banco
        $comCorpo = $this->chamar(self::A, 'GET', '/expedicao/turnos', '{"x":1}');
        $comCorpo->assertStatus(400);
        $this->assertSame('invalid_request', $comCorpo->json('codigo'));
        $mal = $this->chamar(self::A, 'GET', '/expedicao/turnos/nao-uuid');
        $mal->assertStatus(404);
        $inex = $this->chamar(self::A, 'GET', '/expedicao/turnos/00000000-0000-4000-8000-00000000dead');
        $this->assertSame($inex->getContent(), $mal->getContent(), 'path malformado e inexistente -> mesmo 404 uniforme');

        // PII_MARKER (titulo/notas/motivo) nunca em auditoria
        $aud = json_encode(DB::table('expedicao_p4204_auditoria')->get(), JSON_UNESCAPED_UNICODE);
        $this->assertStringNotContainsString('PII_MARKER', (string) $aud);
        $this->assertStringNotContainsString('Turno manhã', (string) $aud);
    }

    public function test_isolamento_a_b_e_motorista_cross_tenant(): void
    {
        $r = $this->chamar(self::A, 'POST', '/expedicao/turnos', $this->turnoBody('2027-02-01T12:00:00Z', '2027-02-01T20:00:00Z'), 'idem-a-000001');
        $r->assertStatus(201);
        $uuidA = $r->json('data.id');

        // A driver de B no corpo -> 404 uniforme
        $cross = $this->chamar(self::A, 'POST', '/expedicao/turnos', ['motorista_id' => self::MOT_B, 'inicio_em' => '2027-02-02T12:00:00Z', 'fim_em' => '2027-02-02T20:00:00Z'], 'idem-a-000002');
        $cross->assertStatus(404);
        $this->assertSame('nao_encontrado', $cross->json('codigo'));

        // habilita B e tenta ler o turno de A: mesmo 404 de inexistente
        $this->flag(self::B, true);
        $b1 = $this->chamar(self::B, 'GET', '/expedicao/turnos/'.$uuidA);
        $b2 = $this->chamar(self::B, 'GET', '/expedicao/turnos/00000000-0000-4000-8000-00000000dead');
        $b1->assertStatus(404);
        $this->assertSame($b1->getContent(), $b2->getContent());
        $listaB = $this->chamar(self::B, 'GET', '/expedicao/turnos?de=2027-02-01&ate=2027-02-02');
        $listaB->assertOk();
        $this->assertSame([], $listaB->json('data'));
        $listaA = $this->chamar(self::A, 'GET', '/expedicao/turnos?de=2027-02-01&ate=2027-02-02');
        $listaA->assertOk();
        $this->assertCount(1, $listaA->json('data'));
        $audB = $this->chamar(self::B, 'GET', '/expedicao/turnos/auditoria');
        $audB->assertOk();
        $this->assertSame([], $audB->json('data'));

        // chave de idempotência de A usada por B -> fluxo isolado de B (não devolve resposta de A)
        $bIdem = $this->chamar(self::B, 'POST', '/expedicao/turnos', ['motorista_id' => self::MOT_B, 'inicio_em' => '2027-02-03T12:00:00Z', 'fim_em' => '2027-02-03T20:00:00Z'], 'idem-a-000001');
        $bIdem->assertStatus(201);
        $this->assertNotSame($uuidA, $bIdem->json('data.id'));
    }

    public function test_intervalos_jornadas_disponibilidade_ausencias_horas_e_rate(): void
    {
        // jornada aberta e fechada; intervalo aberto/encerrado; sobreposição e aberto único
        $j1 = $this->chamar(self::A, 'POST', '/expedicao/turnos/jornadas', ['motorista_id' => self::MOT_A, 'inicio_em' => '2027-03-01T10:00:00Z'], 'idem-jor-0001');
        $j1->assertStatus(201);
        $this->assertSame('console', DB::table('expedicao_p4204_jornadas')->where('company_uuid', self::A)->where('uuid', $j1->json('data.id'))->value('criado_por_tipo'));
        $this->assertSame('aberta', $j1->json('data.situacao'));
        $aberta = $this->chamar(self::A, 'POST', '/expedicao/turnos/jornadas', ['motorista_id' => self::MOT_A, 'inicio_em' => '2027-03-01T11:00:00Z'], 'idem-jor-0002');
        $aberta->assertStatus(409);
        $this->assertSame('jornada_aberta', $aberta->json('codigo'));
        $j1f = $this->chamar(self::A, 'PATCH', '/expedicao/turnos/jornadas/'.$j1->json('data.id'), ['fim_em' => '2027-03-01T12:00:00Z'], 'idem-jor-0003');
        $j1f->assertOk();
        $this->assertSame('encerrada', $j1f->json('data.situacao'));
        $j1noop = $this->chamar(self::A, 'PATCH', '/expedicao/turnos/jornadas/'.$j1->json('data.id'), ['fim_em' => '2027-03-01T12:00:00Z'], 'idem-jor-0004');
        $j1noop->assertOk();
        $j1dif = $this->chamar(self::A, 'PATCH', '/expedicao/turnos/jornadas/'.$j1->json('data.id'), ['fim_em' => '2027-03-01T13:00:00Z'], 'idem-jor-0005');
        $j1dif->assertStatus(409);
        $this->assertSame('jornada_encerrada', $j1dif->json('codigo'));

        $i1 = $this->chamar(self::A, 'POST', '/expedicao/turnos/intervalos', ['motorista_id' => self::MOT_A, 'inicio_em' => '2027-03-01T10:30:00Z', 'fim_em' => '2027-03-01T10:45:00Z', 'duracao_prevista_min' => 15], 'idem-int-0001');
        $i1->assertStatus(201);
        $this->assertSame('console', DB::table('expedicao_p4204_intervalos')->where('company_uuid', self::A)->where('uuid', $i1->json('data.id'))->value('criado_por_tipo'));
        $this->assertSame('encerrado', $i1->json('data.situacao'));
        $i2 = $this->chamar(self::A, 'POST', '/expedicao/turnos/intervalos', ['motorista_id' => self::MOT_A, 'inicio_em' => '2027-03-01T11:30:00Z'], 'idem-int-0002');
        $i2->assertStatus(201);
        $i2del = $this->chamar(self::A, 'DELETE', '/expedicao/turnos/intervalos/'.$i2->json('data.id'), null, 'idem-int-0003');
        $i2del->assertStatus(204);
        $i2del2 = $this->chamar(self::A, 'DELETE', '/expedicao/turnos/intervalos/'.$i2->json('data.id'), null, 'idem-int-0004');
        $i2del2->assertStatus(409);
        $this->assertSame('intervalo_encerrado', $i2del2->json('codigo'));

        // disponibilidade: timezone no corpo -> 422; PUT válido; aprovar sem pedido -> 409
        $semanal = [];
        for ($d = 1; $d <= 7; $d++) {
            $semanal[] = ['day' => $d, 'available' => $d <= 5, 'from' => $d <= 5 ? '08:00' : null, 'to' => $d <= 5 ? '17:00' : null];
        }
        $tz = $this->chamar(self::A, 'PUT', '/expedicao/turnos/disponibilidade/'.self::MOT_A, ['semanal' => $semanal, 'timezone' => 'UTC'], 'idem-disp-001');
        $tz->assertStatus(422);
        $this->assertSame('payload_invalido', $tz->json('codigo'));
        $put = $this->chamar(self::A, 'PUT', '/expedicao/turnos/disponibilidade/'.self::MOT_A, ['semanal' => $semanal], 'idem-disp-002');
        $put->assertOk();
        $this->assertSame('America/Sao_Paulo', $put->json('data.timezone'));
        $this->assertNull($put->json('data.pedido'));
        $semPedido = $this->chamar(self::A, 'POST', '/expedicao/turnos/disponibilidade/'.self::MOT_A.'/aprovar', null, 'idem-disp-003');
        $semPedido->assertStatus(409);
        $this->assertSame('sem_pedido_pendente', $semPedido->json('codigo'));

        // afastamento: cria, sobrepõe, aprova, delete em revisado -> 409; motivo fora da auditoria
        $aus = $this->chamar(self::A, 'POST', '/expedicao/turnos/ausencias', ['motorista_id' => self::MOT_A, 'de' => '2027-04-01', 'ate' => '2027-04-03', 'motivo' => 'PII_MARKER-motivo-saude'], 'idem-aus-0001');
        $aus->assertStatus(201);
        $ausId = $aus->json('data.id');
        $this->assertSame('pendente', $aus->json('data.status'));
        $this->assertSame('console', $aus->json('data.criado_por_tipo'));
        $sobre = $this->chamar(self::A, 'POST', '/expedicao/turnos/ausencias', ['motorista_id' => self::MOT_A, 'de' => '2027-04-03', 'ate' => '2027-04-05'], 'idem-aus-0002');
        $sobre->assertStatus(409);
        $this->assertSame('ausencia_sobreposta', $sobre->json('codigo'));
        $apr = $this->chamar(self::A, 'POST', '/expedicao/turnos/ausencias/'.$ausId.'/aprovar', null, 'idem-aus-0003');
        $apr->assertOk();
        $this->assertSame('aprovado', $apr->json('data.status'));
        $del = $this->chamar(self::A, 'DELETE', '/expedicao/turnos/ausencias/'.$ausId, null, 'idem-aus-0004');
        $del->assertStatus(409);
        $this->assertSame('ausencia_ja_revisada', $del->json('codigo'));
        $this->assertStringNotContainsString('PII_MARKER', (string) json_encode(DB::table('expedicao_p4204_auditoria')->get(), JSON_UNESCAPED_UNICODE));

        // horas: janela 2027-03-01 no fuso America/Sao_Paulo = 03:00Z..2027-03-02 03:00Z
        $this->chamar(self::A, 'POST', '/expedicao/turnos', $this->turnoBody('2027-03-01T10:00:00Z', '2027-03-01T18:00:00Z'), 'idem-hor-0001')->assertStatus(201);
        $horas = $this->chamar(self::A, 'GET', '/expedicao/turnos/horas?de=2027-03-01&ate=2027-03-01');
        $horas->assertOk();
        $this->assertNull($horas->json('meta.regras'));
        $this->assertSame('America/Sao_Paulo', $horas->json('meta.timezone'));
        $linha = collect($horas->json('data'))->firstWhere('motorista_id', self::MOT_A);
        $this->assertNotNull($linha);
        $this->assertSame('sem_regra', $linha['situacao']);
        $this->assertSame(8 * 3600, $linha['planejado_s']);
        $this->assertSame(2 * 3600, $linha['trabalhado_s']);
        $this->assertSame(15 * 60, $linha['intervalo_s']);
        $this->assertSame(1, $linha['turnos']['total']);
        $this->assertSame(1, $linha['turnos']['agendados']);
        $this->assertFalse($linha['jornadas']['aberta']);
        // timezone como query -> 400 invalid_request
        $tzq = $this->chamar(self::A, 'GET', '/expedicao/turnos/horas?timezone=UTC');
        $tzq->assertStatus(400);
        $this->assertSame('invalid_request', $tzq->json('codigo'));

        // rate limit: estouro -> 429 + Retry-After >= 1
        config(['expedicao_p4204.rate.leitura_por_chave' => 1, 'expedicao_p4204.rate.leitura_por_org' => 1]);
        Cache::flush();
        $this->chamar(self::A, 'GET', '/expedicao/turnos')->assertOk();
        $lim = $this->chamar(self::A, 'GET', '/expedicao/turnos');
        $lim->assertStatus(429);
        $this->assertSame('muitas_requisicoes', $lim->json('codigo'));
        $this->assertGreaterThanOrEqual(1, (int) $lim->headers->get('Retry-After'));

        // auditoria append-only: model -> LogicException; trigger MySQL -> 45000
        $aud = Auditoria::query()->where('company_uuid', self::A)->firstOrFail();
        try {
            $aud->depois = ['x' => 1];
            $aud->save();
            $this->fail('update de auditoria deveria falhar');
        } catch (\LogicException) {
            $this->assertTrue(true);
        }
        try {
            DB::table('expedicao_p4204_auditoria')->where('id', $aud->id)->update(['acao' => 'hack']);
            $this->fail('trigger de auditoria deveria impedir UPDATE');
        } catch (\Illuminate\Database\QueryException $e) {
            $this->assertStringContainsString('45000', $e->getMessage());
        }
    }
    public function test_b3_idempotencia_expiracao_5xx_rota_diferente_transicoes_recusas_filtros_cursor(): void
    {
        // ---- §4.5: replay de DELETE 204 sem corpo/Content-Type, sem reexecutar/auditar
        $i = $this->chamar(self::A, 'POST', '/expedicao/turnos/intervalos', ['motorista_id' => self::MOT_A, 'inicio_em' => '2027-05-01T10:00:00Z'], 'idem-b3-int-01');
        $i->assertStatus(201);
        $intId = $i->json('data.id');
        $del = $this->chamar(self::A, 'DELETE', '/expedicao/turnos/intervalos/'.$intId, null, 'idem-b3-del-01');
        $del->assertStatus(204);
        $this->assertSame('', $del->getContent());
        $audCancel = DB::table('expedicao_p4204_auditoria')->where('company_uuid', self::A)->where('acao', 'intervalo.cancelado')->count();
        $replay = $this->chamar(self::A, 'DELETE', '/expedicao/turnos/intervalos/'.$intId, null, 'idem-b3-del-01');
        $replay->assertStatus(204);
        $this->assertSame('true', $replay->headers->get('Idempotency-Replayed'));
        $this->assertSame('', $replay->getContent());
        $this->assertStringNotContainsString('application/json', (string) $replay->headers->get('Content-Type'), 'replay 204 não deve levar Content-Type JSON');
        $this->assertSame($audCancel, DB::table('expedicao_p4204_auditoria')->where('company_uuid', self::A)->where('acao', 'intervalo.cancelado')->count());

        // chave concluída expirada -> tratada como nova (reexecuta -> 409 intervalo_encerrado, sem replay)
        DB::table('expedicao_p4204_idempotencia')->where('company_uuid', self::A)->where('key_hash', hash('sha256', 'idem-b3-del-01'))
            ->update(['expira_em' => gmdate('Y-m-d H:i:s', time() - 60)]);
        $exp = $this->chamar(self::A, 'DELETE', '/expedicao/turnos/intervalos/'.$intId, null, 'idem-b3-del-01');
        $exp->assertStatus(409);
        $this->assertSame('intervalo_encerrado', $exp->json('codigo'));
        $this->assertNull($exp->headers->get('Idempotency-Replayed'));

        // 5xx/erro libera a chave (Idempotencia::liberar) e o retry com a mesma chave é aceito
        $res = Idempotencia::reservar(self::A, 'POST', '/v1/expedicao/turnos', '{"x":1}', 'idem-b3-5xx-01');
        $this->assertFalse($res['replay']);
        Idempotencia::liberar(self::A, $res['id']);
        $res2 = Idempotencia::reservar(self::A, 'POST', '/v1/expedicao/turnos', '{"x":1}', 'idem-b3-5xx-01');
        $this->assertFalse($res2['replay']);
        Idempotencia::liberar(self::A, $res2['id']);

        // mesma chave + MESMO corpo em rota diferente -> 409 idempotency_conflito
        $corpo = $this->turnoBody('2027-05-02T12:00:00Z', '2027-05-02T20:00:00Z', ['notas' => 'PII_MARKER-idem']);
        $this->chamar(self::A, 'POST', '/expedicao/turnos', $corpo, 'idem-b3-rota-01')->assertStatus(201);
        $outraRota = $this->chamar(self::A, 'POST', '/expedicao/turnos/jornadas', $corpo, 'idem-b3-rota-01');
        $outraRota->assertStatus(409);
        $this->assertSame('idempotency_conflito', $outraRota->json('codigo'));
        $this->assertStringNotContainsString('idem-b3-rota-01', $outraRota->getContent());
        $this->assertStringNotContainsString('PII_MARKER', $outraRota->getContent());

        // erro de validação com PII_MARKER não ecoa valor/corpo na resposta
        $eco = $this->chamar(self::A, 'POST', '/expedicao/turnos', ['motorista_id' => self::MOT_A, 'inicio_em' => 'PII_MARKER-inicio', 'fim_em' => '2027-05-02T20:00:00Z'], 'idem-b3-eco-01');
        $eco->assertStatus(422);
        $this->assertStringNotContainsString('PII_MARKER', $eco->getContent());

        // ---- transições restantes: agendado -> em_andamento -> concluido; publicar em terminal -> 409
        $t = $this->chamar(self::A, 'POST', '/expedicao/turnos', $this->turnoBody('2027-05-03T12:00:00Z', '2027-05-03T20:00:00Z'), 'idem-b3-tr-01');
        $t->assertStatus(201);
        $tid = $t->json('data.id');
        $em = $this->chamar(self::A, 'PATCH', '/expedicao/turnos/'.$tid, ['versao' => 1, 'status' => 'em_andamento'], 'idem-b3-tr-02');
        $em->assertOk();
        $this->assertSame('em_andamento', $em->json('data.status'));
        $this->assertSame('on_shift', $em->json('data.state'));
        $this->assertSame(2, $em->json('data.versao'));
        $conv = $this->chamar(self::A, 'PATCH', '/expedicao/turnos/'.$tid, ['versao' => 2, 'status' => 'concluido'], 'idem-b3-tr-03');
        $conv->assertOk();
        $this->assertSame('concluido', $conv->json('data.status'));
        $this->assertSame('done', $conv->json('data.state'));
        $pubTerm = $this->chamar(self::A, 'POST', '/expedicao/turnos/'.$tid.'/publicar', null, 'idem-b3-tr-04');
        $pubTerm->assertStatus(409);
        $this->assertSame('transicao_invalida', $pubTerm->json('codigo'));
        $t2 = $this->chamar(self::A, 'POST', '/expedicao/turnos', $this->turnoBody('2027-05-04T12:00:00Z', '2027-05-04T20:00:00Z'), 'idem-b3-tr-05');
        $t2->assertStatus(201);
        $this->chamar(self::A, 'POST', '/expedicao/turnos/'.$t2->json('data.id').'/cancelar', null, 'idem-b3-tr-06')->assertOk();
        $pubCanc = $this->chamar(self::A, 'POST', '/expedicao/turnos/'.$t2->json('data.id').'/publicar', null, 'idem-b3-tr-07');
        $pubCanc->assertStatus(409);
        $this->assertSame('transicao_invalida', $pubCanc->json('codigo'));

        // ---- recusar disponibilidade (pedido pendente) e aprovar na sequência
        $semanal = [];
        for ($d = 1; $d <= 7; $d++) {
            $semanal[] = ['day' => $d, 'available' => $d <= 5, 'from' => $d <= 5 ? '08:00' : null, 'to' => $d <= 5 ? '17:00' : null];
        }
        $this->chamar(self::A, 'PUT', '/expedicao/turnos/disponibilidade/'.self::MOT_A, ['semanal' => $semanal], 'idem-b3-disp-01')->assertOk();
        $pedido = ['status' => 'pendente', 'dias' => $semanal, 'enviado_em' => '2027-05-05T12:00:00Z', 'revisado_em' => null, 'motivo_recusa' => null];
        DB::table('expedicao_p4204_disponibilidade')->where('company_uuid', self::A)->where('motorista_uuid', self::MOT_A)->update([
            'pedido' => json_encode($pedido, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'pedido_status' => 'pendente', 'pedido_enviado_em' => '2027-05-05 12:00:00', 'pedido_revisado_em' => null, 'pedido_motivo_recusa' => null,
        ]);
        $rec = $this->chamar(self::A, 'POST', '/expedicao/turnos/disponibilidade/'.self::MOT_A.'/recusar', ['motivo' => 'PII_MARKER-recusa'], 'idem-b3-disp-02');
        $rec->assertOk();
        $this->assertSame('recusado', $rec->json('data.pedido.status'));
        $this->assertSame('PII_MARKER-recusa', $rec->json('data.pedido.motivo_recusa'));
        $rec2 = $this->chamar(self::A, 'POST', '/expedicao/turnos/disponibilidade/'.self::MOT_A.'/recusar', null, 'idem-b3-disp-03');
        $rec2->assertStatus(409);
        $this->assertSame('sem_pedido_pendente', $rec2->json('codigo'));
        DB::table('expedicao_p4204_disponibilidade')->where('company_uuid', self::A)->where('motorista_uuid', self::MOT_A)->update([
            'pedido' => json_encode($pedido, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'pedido_status' => 'pendente', 'pedido_enviado_em' => '2027-05-05 12:00:00', 'pedido_revisado_em' => null, 'pedido_motivo_recusa' => null,
        ]);
        $apr = $this->chamar(self::A, 'POST', '/expedicao/turnos/disponibilidade/'.self::MOT_A.'/aprovar', null, 'idem-b3-disp-04');
        $apr->assertOk();
        $this->assertNull($apr->json('data.pedido'));

        // ---- recusar e cancelar afastamento; criado_por_tipo console; motivo fora da auditoria
        $aus1 = $this->chamar(self::A, 'POST', '/expedicao/turnos/ausencias', ['motorista_id' => self::MOT_A, 'de' => '2027-06-01', 'ate' => '2027-06-02'], 'idem-b3-aus-01');
        $aus1->assertStatus(201);
        $this->assertSame('console', $aus1->json('data.criado_por_tipo'));
        $aus2 = $this->chamar(self::A, 'POST', '/expedicao/turnos/ausencias', ['motorista_id' => self::MOT_A, 'de' => '2027-06-03', 'ate' => '2027-06-04'], 'idem-b3-aus-02');
        $aus2->assertStatus(201);
        $recAus = $this->chamar(self::A, 'POST', '/expedicao/turnos/ausencias/'.$aus1->json('data.id').'/recusar', ['motivo' => 'PII_MARKER-recusa-aus'], 'idem-b3-aus-03');
        $recAus->assertOk();
        $this->assertSame('recusado', $recAus->json('data.status'));
        $this->assertSame('PII_MARKER-recusa-aus', $recAus->json('data.motivo_recusa'));
        $delAus = $this->chamar(self::A, 'DELETE', '/expedicao/turnos/ausencias/'.$aus2->json('data.id'), null, 'idem-b3-aus-04');
        $delAus->assertStatus(204);
        $this->assertSame('cancelado', DB::table('expedicao_p4204_ausencias')->where('company_uuid', self::A)->where('uuid', $aus2->json('data.id'))->value('status'));

        // ---- filtros e paginação/cursor (2 turnos agendados na janela: 05-02 e 05-05)
        $this->chamar(self::A, 'POST', '/expedicao/turnos', $this->turnoBody('2027-05-05T12:00:00Z', '2027-05-05T20:00:00Z'), 'idem-b3-filtro-01')->assertStatus(201);
        $l1 = $this->chamar(self::A, 'GET', '/expedicao/turnos?de=2027-05-01&ate=2027-05-10&status=agendado&limite=1');
        $l1->assertOk();
        $this->assertTrue($l1->json('meta.tem_mais'));
        $this->assertNotNull($l1->json('meta.cursor'));
        $this->assertCount(1, $l1->json('data'));
        $c = $l1->json('meta.cursor');
        $l2 = $this->chamar(self::A, 'GET', '/expedicao/turnos?de=2027-05-01&ate=2027-05-10&status=agendado&limite=1&cursor='.rawurlencode((string) $c));
        $l2->assertOk();
        $this->assertCount(1, $l2->json('data'));
        $this->assertNotSame($l1->json('data.0.id'), $l2->json('data.0.id'));
        $badFiltro = $this->chamar(self::A, 'GET', '/expedicao/turnos?status=invalido');
        $badFiltro->assertStatus(422);
        $this->assertSame('filtro_invalido', $badFiltro->json('codigo'));
        $badCursor = $this->chamar(self::A, 'GET', '/expedicao/turnos?cursor=abc');
        $badCursor->assertStatus(422);
        $this->assertSame('cursor_invalido', $badCursor->json('codigo'));
        $audF = $this->chamar(self::A, 'GET', '/expedicao/turnos/auditoria?acao=turno.criado&recurso=turno&limite=1');
        $audF->assertOk();
        $this->assertCount(1, $audF->json('data'));
        $this->assertSame('turno.criado', $audF->json('data.0.acao'));
        $audVazio = $this->chamar(self::A, 'GET', '/expedicao/turnos/auditoria?acao=inexistente');
        $audVazio->assertOk();
        $this->assertSame([], $audVazio->json('data'));

        // PII_MARKER (motivo/motivo_recusa/notas/titulo) nunca em auditoria
        $this->assertStringNotContainsString('PII_MARKER', (string) json_encode(DB::table('expedicao_p4204_auditoria')->get(), JSON_UNESCAPED_UNICODE));
    }

    public function test_b3_auth_rbac_e_503_sem_segredo_ou_cache(): void
    {
        // sem company na sessão -> 403 sem_organizacao (antes de flag/HMAC)
        $semEmpresa = $this->withSession(['api_credential' => 'cred-x'])
            ->call('GET', '/__p4204/expedicao/turnos', [], [], [], ['HTTP_ACCEPT' => 'application/json']);
        $semEmpresa->assertStatus(403);
        $this->assertSame('sem_organizacao', $semEmpresa->json('codigo'));

        // PAT pessoal no grupo de console -> 403 credencial_nao_permitida
        $user = new User();
        $user->forceFill(['uuid' => '0a000000-0000-4000-8000-0000000000f1', 'type' => 'driver', 'status' => 'active', 'company_uuid' => self::A, 'deleted_at' => null]);
        $pat = new PersonalAccessToken(['name' => 'synthetic-token', 'abilities' => []]);
        $pat->setRelation('tokenable', $user);
        $reqPat = Request::create('/__p4204/expedicao/turnos', 'GET');
        Auth::markPersonalAccessToken($reqPat, $pat);
        $this->app['session']->put(['company' => self::A, 'api_credential' => 'cred-'.self::A]);
        $controller = $this->app->make(TurnosController::class);
        $respPat = $controller->listarTurnos($reqPat);
        $this->assertSame(403, $respPat->getStatusCode());
        $this->assertSame('credencial_nao_permitida', (json_decode((string) $respPat->getContent(), true) ?: [])['codigo'] ?? null);

        // flag on sem segredo HMAC -> 503 indisponivel fail-closed
        config(['expedicao_p4204.bff.secret' => '', 'expedicao_p4204.bff.secret_previous' => '']);
        $semSegredo = $this->chamar(self::A, 'GET', '/expedicao/turnos', null, null, self::ATOR, str_repeat('z', 40));
        $semSegredo->assertStatus(503);
        $this->assertSame(['error' => 'Serviço indisponível.', 'codigo' => 'indisponivel'], $semSegredo->json());

        // cache compartilhado indisponível -> 503 fail-closed (não cai em memória)
        config(['expedicao_p4204.bff.secret' => self::SEGREDO, 'cache.default' => 'null']);
        $semCache = $this->chamar(self::A, 'GET', '/expedicao/turnos');
        $semCache->assertStatus(503);
        $this->assertSame('indisponivel', $semCache->json('codigo'));
    }

    public function test_b3_isolamento_a_b_ampliado_intervalos_jornadas_disponibilidade_ausencias_horas(): void
    {
        $this->flag(self::B, true);
        // cria registros em A
        $turno = $this->chamar(self::A, 'POST', '/expedicao/turnos', $this->turnoBody('2027-07-01T10:00:00Z', '2027-07-01T18:00:00Z'), 'idem-iso-t-01');
        $turno->assertStatus(201);
        $jorn = $this->chamar(self::A, 'POST', '/expedicao/turnos/jornadas', ['motorista_id' => self::MOT_A, 'inicio_em' => '2027-07-01T10:00:00Z'], 'idem-iso-j-01');
        $jorn->assertStatus(201);
        $inter = $this->chamar(self::A, 'POST', '/expedicao/turnos/intervalos', ['motorista_id' => self::MOT_A, 'inicio_em' => '2027-07-01T11:00:00Z'], 'idem-iso-i-01');
        $inter->assertStatus(201);
        $aus = $this->chamar(self::A, 'POST', '/expedicao/turnos/ausencias', ['motorista_id' => self::MOT_A, 'de' => '2027-07-10', 'ate' => '2027-07-11'], 'idem-iso-a-01');
        $aus->assertStatus(201);
        $semanal = [];
        for ($d = 1; $d <= 7; $d++) {
            $semanal[] = ['day' => $d, 'available' => false, 'from' => null, 'to' => null];
        }
        $this->chamar(self::A, 'PUT', '/expedicao/turnos/disponibilidade/'.self::MOT_A, ['semanal' => $semanal], 'idem-iso-d-01')->assertOk();

        // B não vê listas/agregado de A
        foreach (['/expedicao/turnos/intervalos?de=2027-07-01&ate=2027-07-02', '/expedicao/turnos/jornadas?de=2027-07-01&ate=2027-07-02', '/expedicao/turnos/ausencias', '/expedicao/turnos/disponibilidade', '/expedicao/turnos/horas?de=2027-07-01&ate=2027-07-02', '/expedicao/turnos/auditoria'] as $uri) {
            $r = $this->chamar(self::B, 'GET', $uri);
            $r->assertOk();
            $this->assertSame([], $r->json('data'), $uri);
        }
        $horasB = $this->chamar(self::B, 'GET', '/expedicao/turnos/horas?de=2027-07-01&ate=2027-07-02&limite=1');
        $horasB->assertOk();
        $this->assertFalse($horasB->json('meta.tem_mais'));
        $this->assertNull($horasB->json('meta.cursor'));

        // B em ids de A: 404 uniforme comparado a inexistente
        $inexist = '00000000-0000-4000-8000-00000000dead';
        // rota completa com {id}; o inexistente usa a mesma rota trocando só o id.
        $pares = [
            ['GET', '/expedicao/turnos/{id}', $turno->json('data.id')],
            ['PATCH', '/expedicao/turnos/{id}', $turno->json('data.id')],
            ['POST', '/expedicao/turnos/{id}/publicar', $turno->json('data.id')],
            ['POST', '/expedicao/turnos/{id}/cancelar', $turno->json('data.id')],
            ['PATCH', '/expedicao/turnos/jornadas/{id}', $jorn->json('data.id')],
            ['PATCH', '/expedicao/turnos/intervalos/{id}', $inter->json('data.id')],
            ['DELETE', '/expedicao/turnos/intervalos/{id}', $inter->json('data.id')],
            ['POST', '/expedicao/turnos/ausencias/{id}/aprovar', $aus->json('data.id')],
            ['POST', '/expedicao/turnos/ausencias/{id}/recusar', $aus->json('data.id')],
            ['DELETE', '/expedicao/turnos/ausencias/{id}', $aus->json('data.id')],
        ];
        foreach ($pares as [$metodo, $rota, $id]) {
            $body = $metodo === 'PATCH' && str_contains($rota, '/turnos/{id}') ? ['versao' => 1, 'titulo' => 'x'] : ($metodo === 'PATCH' ? ['fim_em' => '2027-07-01T12:00:00Z'] : null);
            $idem = 'idem-iso-b-'.substr(hash('sha256', $metodo.$rota.(string) $id), 0, 12);
            $rA = $this->chamar(self::B, $metodo, str_replace('{id}', (string) $id, $rota), $body, $idem);
            $rN = $this->chamar(self::B, $metodo, str_replace('{id}', $inexist, $rota), $body, $idem.'n');
            if ($rA->getStatusCode() === 409 || $rA->getStatusCode() === 422) {
                // recurso não resolvido na B nunca deve expor existência: compara com inexistente
                $this->assertSame($rN->getStatusCode(), $rA->getStatusCode(), $metodo.' '.$rota);
                $this->assertSame($rN->getContent(), $rA->getContent(), $metodo.' '.$rota);
            } else {
                $rA->assertStatus(404);
                $this->assertSame('nao_encontrado', $rA->json('codigo'));
                $this->assertSame($rN->getContent(), $rA->getContent(), $metodo.' '.$rota);
            }
        }

        // B PUT disponibilidade em motorista de A -> 404 uniforme (igual a inexistente)
        $putB = $this->chamar(self::B, 'PUT', '/expedicao/turnos/disponibilidade/'.self::MOT_A, ['semanal' => $semanal], 'idem-iso-b-put-01');
        $putN = $this->chamar(self::B, 'PUT', '/expedicao/turnos/disponibilidade/'.$inexist, ['semanal' => $semanal], 'idem-iso-b-put-02');
        $putB->assertStatus(404);
        $this->assertSame($putN->getContent(), $putB->getContent());
        // B POST ausências com motorista de A -> 404 uniforme (igual a inexistente)
        $ausB = $this->chamar(self::B, 'POST', '/expedicao/turnos/ausencias', ['motorista_id' => self::MOT_A, 'de' => '2027-07-20', 'ate' => '2027-07-21'], 'idem-iso-b-aus-01');
        $ausN = $this->chamar(self::B, 'POST', '/expedicao/turnos/ausencias', ['motorista_id' => $inexist, 'de' => '2027-07-20', 'ate' => '2027-07-21'], 'idem-iso-b-aus-02');
        $ausB->assertStatus(404);
        $this->assertSame($ausN->getContent(), $ausB->getContent());
        // B aprovar/recusar disponibilidade de A/MOT_A e inexistente -> mesmo 409 (sem oráculo)
        $apB = $this->chamar(self::B, 'POST', '/expedicao/turnos/disponibilidade/'.self::MOT_A.'/aprovar', null, 'idem-iso-b-ap-01');
        $apN = $this->chamar(self::B, 'POST', '/expedicao/turnos/disponibilidade/'.$inexist.'/aprovar', null, 'idem-iso-b-ap-02');
        $apB->assertStatus(409);
        $this->assertSame($apN->getContent(), $apB->getContent());
    }

}
