<?php

namespace Tests\Unit\Support\Expedicao\P4204;

use App\Support\Expedicao\P4204\AutenticacaoInterna;
use App\Support\Expedicao\P4204\Cursor;
use App\Support\Expedicao\P4204\Entrada;
use App\Support\Expedicao\P4204\Erro;
use App\Support\Expedicao\P4204\Idempotencia;
use App\Support\Expedicao\P4204\Segredos;
use Illuminate\Http\Request;
use Tests\TestCase;

/**
 * P4.2-04: canonical/HMAC (C-03), segredos com domínio (C-05), entrada
 * estrita + distinção L (C-11), cursor e Idempotency-Key (C-08). Sem banco.
 */
class P4204ContratoTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config([
            'expedicao_p4204.bff.secret' => str_repeat('a', 40),
            'expedicao_p4204.bff.secret_previous' => '',
            'expedicao_p4204.rate.secret' => str_repeat('r', 40),
        ]);
    }

    public function test_canonical_exato_com_query_crua_e_ator_assinado(): void
    {
        $req = Request::create('/v1/expedicao/turnos/horas?ate=2027-01-02&de=2027-01-01', 'GET');
        $target = AutenticacaoInterna::requestTarget($req);
        $this->assertSame('/v1/expedicao/turnos/horas?ate=2027-01-02&de=2027-01-01', $target);
        $ator = 'usuario:0a000000-0000-4000-8000-0000000000a1';
        $canon = AutenticacaoInterna::canonical('get', $target, '', 1700000000, 'nonce-sintetico-0001', $ator);
        $this->assertSame("GET\n".$target."\n".hash('sha256', '')."\n1700000000\nnonce-sintetico-0001\n".$ator, $canon);

        $header = AutenticacaoInterna::headerValue(str_repeat('a', 40), 'GET', $target, '', 1700000000, $ator, 'nonce-sintetico-0001');
        $campos = AutenticacaoInterna::parseHeader($header);
        $this->assertSame(1700000000, $campos['t']);
        $this->assertSame('nonce-sintetico-0001', $campos['n']);
        $chave = hash_hmac('sha256', Segredos::DOM_HMAC, str_repeat('a', 40), true);
        $this->assertSame(AutenticacaoInterna::sign($chave, 'GET', $target, '', 1700000000, 'nonce-sintetico-0001', $ator), $campos['v1']);
    }

    public function test_parse_header_rejeita_malformado(): void
    {
        $this->assertNull(AutenticacaoInterna::parseHeader(''));
        $this->assertNull(AutenticacaoInterna::parseHeader('lixo'));
        $this->assertNull(AutenticacaoInterna::parseHeader('t=1,n=short,v1=abc'));
        $this->assertNull(AutenticacaoInterna::parseHeader('t=123,n=nonce-sintetico-0001,v1=zz'));
        $this->assertNull(AutenticacaoInterna::parseHeader('t=123,n=nonce-sintetico-0001,v1='.str_repeat('A', 64)));
    }

    public function test_ator_minusculo_estrito(): void
    {
        $this->assertMatchesRegularExpression(AutenticacaoInterna::ATOR_RE, 'usuario:0a000000-0000-4000-8000-0000000000a1');
        $this->assertDoesNotMatchRegularExpression(AutenticacaoInterna::ATOR_RE, 'usuario:0A000000-0000-4000-8000-0000000000A1');
        $this->assertDoesNotMatchRegularExpression(AutenticacaoInterna::ATOR_RE, 'api_key:0a000000-0000-4000-8000-0000000000a1');
        $this->assertDoesNotMatchRegularExpression(AutenticacaoInterna::ATOR_RE, '0a000000-0000-4000-8000-0000000000a1');
        $this->assertDoesNotMatchRegularExpression(AutenticacaoInterna::ATOR_RE, 'usuario:0a000000-0000-4000-8000-0000000000a');
    }

    public function test_segredos_com_dominio_e_fail_closed(): void
    {
        $chaves = Segredos::chavesHmac();
        $this->assertCount(1, $chaves);
        $this->assertSame(hash_hmac('sha256', 'expedicao:p4204:hmac:v1:', str_repeat('a', 40), true), $chaves[0]);
        $rate = Segredos::chaveRate();
        $this->assertSame(hash_hmac('sha256', 'expedicao:p4204:rate:v1:', str_repeat('r', 40), true), $rate);
        $this->assertNotSame($chaves[0], $rate);
        $this->assertNotSame(str_repeat('a', 40), $chaves[0]);

        // presente porém curta -> 503 (nunca degrada)
        config(['expedicao_p4204.bff.secret' => 'curta']);
        try {
            Segredos::chavesHmac();
            $this->fail('segredo curto deveria falhar');
        } catch (Erro $e) {
            $this->assertSame(503, $e->status);
            $this->assertSame('indisponivel', $e->codigo);
        }

        // rate ausente -> fallback BFF_SECRET >= 32 com o MESMO domínio de rate
        config(['expedicao_p4204.bff.secret' => str_repeat('b', 40), 'expedicao_p4204.rate.secret' => '']);
        $this->assertSame(hash_hmac('sha256', 'expedicao:p4204:rate:v1:', str_repeat('b', 40), true), Segredos::chaveRate());

        // rate presente curta -> 503
        config(['expedicao_p4204.rate.secret' => 'curta']);
        try {
            Segredos::chaveRate();
            $this->fail('rate curto deveria falhar');
        } catch (Erro $e) {
            $this->assertSame(503, $e->status);
        }
    }

    public function test_query_allowlist_case_sensitive_sem_repeticao_timezone_400(): void
    {
        $permitidas = ['de', 'ate', 'motorista', 'limite', 'cursor'];
        $ok = Request::create('/x?de=2027-01-01&ate=2027-01-02&limite=10', 'GET');
        $this->assertSame(['de' => '2027-01-01', 'ate' => '2027-01-02', 'limite' => '10'], Entrada::query($ok, $permitidas));
        foreach (['LIMITE=1', 'limite=1&limite=2', 'timezone=UTC', 'tenant=x', 'company_uuid=x'] as $qs) {
            try {
                Entrada::query(Request::create('/x?'.$qs, 'GET'), $permitidas);
                $this->fail('query deveria ser 400: '.$qs);
            } catch (Erro $e) {
                $this->assertSame(400, $e->status, $qs);
                $this->assertSame('invalid_request', $e->codigo);
            }
        }
    }

    public function test_corpo_estrito_chaves_exatas_tenant_prototipo_e_timezone(): void
    {
        $mk = fn (string $raw) => Request::create('/x', 'POST', [], [], [], ['CONTENT_TYPE' => 'application/json'], $raw);

        $ok = Entrada::corpo($mk('{"semanal":[]}'), ['semanal']);
        $this->assertSame(['semanal' => []], $ok);

        $r = $this->esperarErro(fn () => Entrada::corpo($mk('{'), ['semanal']));
        $this->assertSame([400, 'json_invalido'], [$r->status, $r->codigo]);
        $r = $this->esperarErro(fn () => Entrada::corpo($mk('[]'), ['semanal']));
        $this->assertSame([422, 'payload_invalido'], [$r->status, $r->codigo]);
        $this->assertSame([], Entrada::corpo($mk('{}'), ['semanal']));
        $r = $this->esperarErro(fn () => Entrada::corpo($mk('{"semanal":[] , "timezone":"UTC"}'), ['semanal']));
        $this->assertSame(422, $r->status);
        $this->assertArrayHasKey('timezone', $r->erros);
        foreach (['company_uuid', 'organization_id', 'tenant', 'organization', 'company', 'empresa', 'org', '__proto__', 'constructor', 'prototype'] as $chave) {
            $r = $this->esperarErro(fn () => Entrada::corpo($mk('{"'.$chave.'":"x"}'), ['semanal']));
            $this->assertSame(422, $r->status, $chave);
        }
        // protótipo aninhado
        $r = $this->esperarErro(fn () => Entrada::corpo($mk('{"semanal":[{"__proto__":{"x":1}}]}'), ['semanal']));
        $this->assertSame(422, $r->status);
        // content-type errado -> 415
        $req = Request::create('/x', 'POST', [], [], [], ['CONTENT_TYPE' => 'text/plain'], '{}');
        $this->assertSame(415, $this->esperarErro(fn () => Entrada::corpo($req, ['semanal']))->status);
        // corpo grande -> 413
        $grande = '{"x":"'.str_repeat('a', 17000).'"}';
        $this->assertSame(413, $this->esperarErro(fn () => Entrada::corpo($mk($grande), ['x']))->status);
        // GET/DELETE com corpo -> 400 invalid_request
        $r = $this->esperarErro(fn () => Entrada::semCorpo(Request::create('/x', 'GET', [], [], [], [], '{"a":1}')));
        $this->assertSame([400, 'invalid_request'], [$r->status, $r->codigo]);
    }

    public function test_janela_e_formato_invalido(): void
    {
        $tz = new \DateTimeZone('America/Sao_Paulo');
        $j = Entrada::janela(['de' => '2027-01-01', 'ate' => '2027-01-01'], $tz);
        $this->assertSame('2027-01-01 03:00:00', $j['inicio_utc']);
        $this->assertSame('2027-01-02 03:00:00', $j['fim_utc']);
        $this->assertSame('America/Sao_Paulo', $j['tz']);
        $r = $this->esperarErro(fn () => Entrada::janela(['de' => '2027-01-02', 'ate' => '2027-01-01'], $tz));
        $this->assertSame([422, 'janela_invalida'], [$r->status, $r->codigo]);
        $r = $this->esperarErro(fn () => Entrada::janela(['de' => '2027-01-01', 'ate' => '2027-03-10'], $tz));
        $this->assertSame([422, 'janela_invalida'], [$r->status, $r->codigo]);
        $r = $this->esperarErro(fn () => Entrada::janela(['de' => '01/01/2027'], $tz));
        $this->assertSame([422, 'filtro_invalido'], [$r->status, $r->codigo]);
    }

    public function test_cursor_hmac_e_idempotency_key(): void
    {
        $c = Cursor::encode(['id' => 7, 'inicio_em' => '2027-01-01 10:00:00']);
        $this->assertSame(['id' => 7, 'inicio_em' => '2027-01-01 10:00:00'], Cursor::decode($c));
        $r = $this->esperarErro(fn () => Cursor::decode($c.'x'));
        $this->assertSame([422, 'cursor_invalido'], [$r->status, $r->codigo]);
        $this->assertSame('chave-valida-01', Idempotencia::validarKey('chave-valida-01'));
        foreach ([null, '', 'curta', 'com espaço!'] as $k) {
            $r = $this->esperarErro(fn () => Idempotencia::validarKey($k));
            $this->assertSame([422, 'idempotency_key_invalida'], [$r->status, $r->codigo]);
        }
    }

    public function test_canonical_query_percent_encoded_skew_expirado_e_corpo_adulterado(): void
    {
        $qs = 'status=agendado%2Cem_andamento&cursor=a%2Bb%3Ac~d%20e';
        $req = Request::create('/v1/expedicao/turnos?'.$qs, 'GET');
        $target = AutenticacaoInterna::requestTarget($req);
        $this->assertSame('/v1/expedicao/turnos?'.$qs, $target, 'request-target cru preserva percent-encoding');
        $ator = 'usuario:0a000000-0000-4000-8000-0000000000a1';
        $canon = AutenticacaoInterna::canonical('GET', $target, '', 1700000000, 'nonce-sintetico-0001', $ator);
        $this->assertStringContainsString("\n".$qs."\n", $canon);
        $parsed = Entrada::query($req, ['status', 'cursor']);
        $this->assertSame('agendado,em_andamento', $parsed['status']);
        $this->assertSame('a+b:c~d e', $parsed['cursor']);

        $agora = time();
        $assinar = static function (string $metodo, string $alvo, string $corpo, int $t, string $ator): array {
            $nonce = 'nonce-sintetico-'.substr(hash('sha256', $metodo.$alvo.$t.$corpo), 0, 10);
            return [
                'HTTP_X_EXPEDICAO_P4204' => AutenticacaoInterna::headerValue(str_repeat('a', 40), $metodo, $alvo, $corpo, $t, $ator, $nonce),
                'HTTP_X_EXPEDICAO_P4204_ATOR' => $ator,
            ];
        };
        $alvo = '/v1/expedicao/turnos';

        // skew expirado (> 60 s) -> 401 uniforme
        $rSkew = Request::create($alvo, 'GET', [], [], [], $assinar('GET', $alvo, '', $agora - 61, $ator));
        $eSkew = $this->esperarErro(fn () => AutenticacaoInterna::verificar($rSkew));
        $this->assertSame([401, 'nao_autorizado'], [$eSkew->status, $eSkew->codigo]);

        // corpo adulterado depois de assinado -> 401 uniforme
        $hdr = $assinar('POST', $alvo, '{"a":2}', $agora, $ator);
        $rAdul = Request::create($alvo, 'POST', [], [], [], $hdr + ['CONTENT_TYPE' => 'application/json'], '{"a":1}');
        $eAdul = $this->esperarErro(fn () => AutenticacaoInterna::verificar($rAdul));
        $this->assertSame([401, 'nao_autorizado'], [$eAdul->status, $eAdul->codigo]);
    }

    private function esperarErro(callable $fn): Erro
    {
        try {
            $fn();
        } catch (Erro $e) {
            return $e;
        }
        $this->fail('Erro esperado não foi lançado');
    }
}
