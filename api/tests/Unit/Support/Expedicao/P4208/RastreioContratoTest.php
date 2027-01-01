<?php

namespace Tests\Unit\Support\Expedicao\P4208;

use App\Support\Expedicao\P4208\InternoAuth;
use App\Support\Expedicao\P4208\LimitesRastreio;
use App\Support\Expedicao\P4208\PedidosRastreio;
use App\Support\Expedicao\P4208\RastreioUtil;
use Illuminate\Http\Request;
use Tests\TestCase;

/**
 * P4.2-08: utilitários puros do rastreio (token forte, hash de token/PIN,
 * URL https limpa, cursor opaco) e regra "em rota". Sem banco.
 */
class RastreioContratoTest extends TestCase
{
    public function test_token_forte_e_hash(): void
    {
        $t1 = RastreioUtil::tokenForte();
        $t2 = RastreioUtil::tokenForte();
        $this->assertNotSame($t1, $t2);
        $this->assertSame(43, strlen($t1));
        $this->assertMatchesRegularExpression('/^[A-Za-z0-9_-]{43}$/', $t1);
        $this->assertSame(64, strlen(RastreioUtil::hashToken($t1)));
        $this->assertSame(hash('sha256', $t1), RastreioUtil::hashToken($t1));
        $this->assertNotSame(RastreioUtil::hashToken($t1), RastreioUtil::hashToken($t2));
    }

    public function test_pin_so_em_hash_pbkdf2_com_salt_e_confere(): void
    {
        $hash = RastreioUtil::codificarPin('123456');
        $this->assertStringStartsWith('pbkdf2$120000$', $hash);
        $this->assertStringNotContainsString('123456', $hash);
        $this->assertTrue(RastreioUtil::verificarPin('123456', $hash));
        $this->assertFalse(RastreioUtil::verificarPin('654321', $hash));
        $this->assertFalse(RastreioUtil::verificarPin('123456', null));
        $this->assertFalse(RastreioUtil::verificarPin('123456', '123456'));
        $this->assertNotSame($hash, RastreioUtil::codificarPin('123456'), 'salt novo por PIN');
    }

    public function test_origem_publica_exige_https_limpa(): void
    {
        $this->assertTrue(RastreioUtil::origemPublicaValida('https://rastreio.exemplo.test'));
        $this->assertTrue(RastreioUtil::origemPublicaValida('https://rastreio.exemplo.test/rastreio'));
        foreach ([
            '',
            'http://rastreio.exemplo.test',
            'https://usuario:senha@rastreio.exemplo.test',
            'https://usuario@rastreio.exemplo.test',
            'https://rastreio.exemplo.test/?token=abc',
            'https://rastreio.exemplo.test/?key=abc',
            'https://rastreio.exemplo.test/#x',
            'javascript:alert(1)',
        ] as $url) {
            $this->assertFalse(RastreioUtil::origemPublicaValida($url), "aceitou origem inválida: {$url}");
        }
    }

    public function test_logo_url_same_origin_ou_allowlist_e_sem_query_fragment(): void
    {
        $origem = 'https://rastreio.exemplo.test';
        $this->assertTrue(RastreioUtil::logoUrlPermitida('/branding/logo.png', $origem));
        $this->assertTrue(RastreioUtil::logoUrlPermitida('https://rastreio.exemplo.test/logo.png', $origem));
        $this->assertFalse(RastreioUtil::logoUrlPermitida('https://cdn.exemplo.test/logo.png', $origem), 'terceiro sem allowlist');
        $this->assertTrue(RastreioUtil::logoUrlPermitida('https://cdn.exemplo.test/logo.png', $origem, ['cdn.exemplo.test']));
        foreach ([
            'http://rastreio.exemplo.test/logo.png',
            'https://u:p@rastreio.exemplo.test/logo.png',
            'https://rastreio.exemplo.test/logo.png?token=abc',
            'https://rastreio.exemplo.test/logo.png#x',
            'https://rastreio.exemplo.test:8443/logo.png',
            '//cdn.exemplo.test/logo.png',
            '/../secreto.png',
            'javascript:alert(1)',
            'https://cdn.exemplo.test/logo.png?v=2',
        ] as $url) {
            $this->assertFalse(RastreioUtil::logoUrlPermitida($url, $origem, ['cdn.exemplo.test']), "aceitou logo inválida: {$url}");
        }
    }

    public function test_texto_literal_sem_html(): void
    {
        $this->assertSame('Controlador X', RastreioUtil::textoLiteral('<b>Controlador</b> <script>alert(1)</script>X'));
        $this->assertSame('sem tags aqui', RastreioUtil::textoLiteral("  sem <i>tags</i>\n aqui "));
        $this->assertSame(10, mb_strlen(RastreioUtil::textoLiteral(str_repeat('a', 50), 10)));
    }

    public function test_rate_limit_chave_hmac_nao_e_sha256_puro(): void
    {
        config(['expedicao_p4208.rate.hmac_secret' => str_repeat('k', 40), 'expedicao_p4208.interno.secret' => '', 'expedicao_p4208.interno.secret_previous' => '']);
        $chave = LimitesRastreio::chave('numero', 'PED-0001');
        $this->assertSame(32, strlen($chave));
        $this->assertNotSame(substr(hash('sha256', 'numero:PED-0001'), 0, 32), $chave);
        $this->assertNotSame(substr(hash('sha256', 'PED-0001'), 0, 32), $chave);
        $this->assertSame($chave, LimitesRastreio::chave('numero', 'PED-0001'));
        $this->assertNotSame($chave, LimitesRastreio::chave('token', 'PED-0001'));
        config(['expedicao_p4208.rate.hmac_secret' => str_repeat('z', 40)]);
        $this->assertNotSame($chave, LimitesRastreio::chave('numero', 'PED-0001'), 'segredo muda o bucket');
    }

    public function test_cursor_opaco_ida_e_volta_e_lixo(): void
    {
        $c = RastreioUtil::cursorCodificar(['t' => '2026-12-31 10:00:00', 'o' => '0a000000-0000-4000-8000-000000000001']);
        $this->assertMatchesRegularExpression('/^[A-Za-z0-9_-]+$/', $c);
        $this->assertSame('2026-12-31 10:00:00', RastreioUtil::cursorDecodificar($c)['t'] ?? null);
        foreach (['', '***', 'bmFvLWpzb24', str_repeat('a', 301)] as $lixo) {
            $this->assertNull(RastreioUtil::cursorDecodificar($lixo), $lixo);
        }
    }

    public function test_interno_auth_hmac_canonical_e_header(): void
    {
        config(['expedicao_p4208.interno.secret' => str_repeat('a', 40), 'expedicao_p4208.interno.secret_previous' => '', 'expedicao_p4208.interno.max_skew_seconds' => 300]);
        $canonical = InternoAuth::canonical('POST', '/int/v1/x', '{"a":1}', 1700000000);
        $this->assertSame("POST\n/int/v1/x\n".hash('sha256', '{"a":1}')."\n1700000000", $canonical);
        $sig = InternoAuth::sign(str_repeat('a', 40), 'POST', '/int/v1/x', '{"a":1}', 1700000000);
        $this->assertSame(hash_hmac('sha256', $canonical, str_repeat('a', 40)), $sig);
        $this->assertSame('t=1700000000,v1='.$sig, InternoAuth::headerValue(str_repeat('a', 40), 'POST', '/int/v1/x', '{"a":1}', 1700000000));
        foreach (['', 'lixo', 't=1,v1=x,v1=y', '=x', 't=1,v1'] as $ruim) {
            $this->assertNull(InternoAuth::parseHeader($ruim), $ruim);
        }
        $this->assertSame(['t' => '1', 'v1' => 'abc'], InternoAuth::parseHeader('t=1, v1=abc'));
    }

    public function test_interno_auth_verify_fail_closed(): void
    {
        config(['expedicao_p4208.interno.secret' => str_repeat('a', 40), 'expedicao_p4208.interno.secret_previous' => str_repeat('b', 40), 'expedicao_p4208.interno.max_skew_seconds' => 300]);
        $agora = time();
        $body = '{"numero":"PED-1","token":"x"}';
        $req = fn (?string $header) => Request::create('/int/v1/expedicao/rastreio/publico/consultar', 'POST', [], [], [], $header === null ? [] : ['HTTP_X_EXPEDICAO_INTERNO' => $header], $body);

        $ok = InternoAuth::verify($req(InternoAuth::headerValue(str_repeat('a', 40), 'POST', '/int/v1/expedicao/rastreio/publico/consultar', $body, $agora)));
        $this->assertTrue($ok['ok']);
        $prev = InternoAuth::verify($req(InternoAuth::headerValue(str_repeat('b', 40), 'POST', '/int/v1/expedicao/rastreio/publico/consultar', $body, $agora)));
        $this->assertTrue($prev['ok'], 'secret anterior aceito para rotação');

        foreach ([
            null,
            'lixo',
            InternoAuth::headerValue(str_repeat('c', 40), 'POST', '/int/v1/expedicao/rastreio/publico/consultar', $body, $agora),
            InternoAuth::headerValue(str_repeat('a', 40), 'POST', '/int/v1/expedicao/rastreio/publico/consultar', $body.' ', $agora),
            InternoAuth::headerValue(str_repeat('a', 40), 'POST', '/int/v1/expedicao/rastreio/publico/consultar', $body, $agora - 3600),
            InternoAuth::headerValue(str_repeat('a', 40), 'POST', '/int/v1/outro', $body, $agora),
        ] as $i => $header) {
            $r = InternoAuth::verify($req($header));
            $this->assertFalse($r['ok'], 'caso inválido '.$i);
            $this->assertSame(401, $r['status']);
            $this->assertSame(['error' => 'Não autorizado.', 'codigo' => 'nao_autorizado'], $r['body']);
        }

        config(['expedicao_p4208.interno.secret' => '', 'expedicao_p4208.interno.secret_previous' => '']);
        $r = InternoAuth::verify($req(InternoAuth::headerValue(str_repeat('a', 40), 'POST', '/int/v1/expedicao/rastreio/publico/consultar', $body, $agora)));
        $this->assertFalse($r['ok']);
        $this->assertSame(503, $r['status']);
        $this->assertSame(['error' => 'Rastreamento indisponível.', 'codigo' => 'indisponivel'], $r['body']);
    }

    public function test_status_em_rota_allowlist_e_numero_publico(): void
    {
        config(['expedicao_p4208.status_em_rota' => ['dispatched', 'started']]);
        $this->assertTrue(PedidosRastreio::statusEmRota('dispatched'));
        $this->assertTrue(PedidosRastreio::statusEmRota('started'));
        foreach (['created', 'completed', 'canceled', 'dispatched_extra', ''] as $status) {
            $this->assertFalse(PedidosRastreio::statusEmRota($status), $status);
        }
        $this->assertSame('A-1', PedidosRastreio::numero((object) ['internal_id' => 'A-1', 'public_id' => 'PED-A']));
        $this->assertSame('PED-A', PedidosRastreio::numero((object) ['internal_id' => null, 'public_id' => 'PED-A']));
        $this->assertNull(PedidosRastreio::numero((object) ['internal_id' => '', 'public_id' => null]));
    }
}
