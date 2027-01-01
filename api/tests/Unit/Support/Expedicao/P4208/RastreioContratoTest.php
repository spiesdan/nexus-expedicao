<?php

namespace Tests\Unit\Support\Expedicao\P4208;

use App\Support\Expedicao\P4208\InternoAuth;
use App\Support\Expedicao\P4208\LimitesRastreio;
use App\Support\Expedicao\P4208\PedidosRastreio;
use App\Support\Expedicao\P4208\RastreioUtil;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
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

    public function test_pin_so_em_hash_bcrypt_com_salt_e_confere(): void
    {
        $hash = RastreioUtil::codificarPin('123456');
        $this->assertStringStartsWith('$2y$12$', $hash);
        $this->assertStringNotContainsString('123456', $hash);
        $this->assertTrue(password_verify('123456', $hash));
        $this->assertTrue(RastreioUtil::verificarPin('123456', $hash));
        $this->assertFalse(RastreioUtil::verificarPin('654321', $hash));
        $this->assertFalse(RastreioUtil::verificarPin('abc', $hash));
        $this->assertFalse(RastreioUtil::verificarPin(['x'], $hash));
        $this->assertFalse(RastreioUtil::verificarPin('123456', null));
        $this->assertFalse(RastreioUtil::verificarPin('123456', '123456'));
        $this->assertNotSame($hash, RastreioUtil::codificarPin('123456'), 'salt novo por PIN');
        RastreioUtil::queimarTempoPin('000000');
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
        config([
            'expedicao_p4208.rate.secret' => str_repeat('k', 40),
            'expedicao_p4208.bff.secret' => '',
            'expedicao_p4208.bff.secret_previous' => '',
            'expedicao_p4208.ip_hmac.secret' => str_repeat('i', 40),
            'expedicao_p4208.ip_hmac.secret_previous' => '',
        ]);
        $chave = LimitesRastreio::chave('numero', 'PED-0001');
        $this->assertSame(32, strlen($chave));
        $this->assertNotSame(substr(hash('sha256', 'numero:PED-0001'), 0, 32), $chave);
        $this->assertNotSame(substr(hash('sha256', 'PED-0001'), 0, 32), $chave);
        $this->assertSame($chave, LimitesRastreio::chave('numero', 'PED-0001'));
        $this->assertNotSame($chave, LimitesRastreio::chave('token', 'PED-0001'));
        $ip = LimitesRastreio::chave('ip', 'aabbccddeeff00112233445566778899');
        $this->assertNotSame($ip, substr(hash('sha256', 'ip:aabbccddeeff00112233445566778899'), 0, 32));
        config(['expedicao_p4208.rate.secret' => str_repeat('z', 40)]);
        $this->assertNotSame($chave, LimitesRastreio::chave('numero', 'PED-0001'), 'segredo muda o bucket');
        // Bucket de IP usa o segredo dedicado de ip_hmac (sem fallback para o do rate).
        config(['expedicao_p4208.ip_hmac.secret' => '', 'expedicao_p4208.ip_hmac.secret_previous' => '']);
        try {
            LimitesRastreio::chave('ip', 'aabbccddeeff00112233445566778899');
            $this->fail('bucket de IP sem ip_hmac.secret deveria falhar fechado');
        } catch (\App\Support\Expedicao\P4208\RastreioErro $e) {
            $this->assertSame(503, $e->status);
        }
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
        config(['expedicao_p4208.bff.secret' => str_repeat('a', 40), 'expedicao_p4208.bff.secret_previous' => '', 'expedicao_p4208.bff.max_skew_seconds' => 60]);
        $nonce = 'nonce-sintetico-16';
        $canonical = InternoAuth::canonical('POST', '/int/v1/x', '{"a":1}', 1700000000, $nonce);
        $this->assertSame("POST\n/int/v1/x\n".hash('sha256', '{"a":1}')."\n1700000000\n".$nonce, $canonical);
        $sig = InternoAuth::sign(str_repeat('a', 40), 'POST', '/int/v1/x', '{"a":1}', 1700000000, $nonce);
        $this->assertSame(hash_hmac('sha256', $canonical, str_repeat('a', 40)), $sig);
        $this->assertSame('t=1700000000,n='.$nonce.',v1='.$sig, InternoAuth::headerValue(str_repeat('a', 40), 'POST', '/int/v1/x', '{"a":1}', 1700000000, $nonce));
        $this->assertSame(3, count(explode(',', InternoAuth::headerValue(str_repeat('a', 40), 'POST', '/int/v1/x', '{"a":1}', 1700000000))));
        foreach (['', 'lixo', 't=1,n=x,v1=y,v1=z', '=x', 't=1,v1'] as $ruim) {
            $this->assertNull(InternoAuth::parseHeader($ruim), $ruim);
        }
        $this->assertSame(['t' => '1', 'n' => $nonce, 'v1' => 'abc'], InternoAuth::parseHeader('t=1, n='.$nonce.', v1=abc'));
    }

    public function test_interno_auth_verify_fail_closed_com_nonce_replay(): void
    {
        Cache::flush();
        config([
            'expedicao_p4208.bff.secret' => str_repeat('a', 40),
            'expedicao_p4208.bff.secret_previous' => str_repeat('b', 40),
            'expedicao_p4208.bff.max_skew_seconds' => 60,
        ]);
        $agora = time();
        $body = '{"numero":"PED-1","token":"x"}';
        $uri = '/int/v1/expedicao/rastreio/publico/consultar';
        $req = fn (?string $header, string $corpo = '') => Request::create($uri, 'POST', [], [], [], $header === null ? [] : ['HTTP_X_EXPEDICAO_P4208' => $header], $corpo === '' ? $body : $corpo);

        $headerA = InternoAuth::headerValue(str_repeat('a', 40), 'POST', $uri, $body, $agora);
        $ok = InternoAuth::verify($req($headerA));
        $this->assertTrue($ok['ok']);
        $replay = InternoAuth::verify($req($headerA));
        $this->assertFalse($replay['ok'], 'nonce repetido deve ser rejeitado (anti-replay SET NX)');
        $this->assertSame(401, $replay['status']);
        $this->assertSame(['error' => 'Não autorizado.', 'codigo' => 'nao_autorizado'], $replay['body']);

        $prev = InternoAuth::verify($req(InternoAuth::headerValue(str_repeat('b', 40), 'POST', $uri, $body, $agora)));
        $this->assertTrue($prev['ok'], 'secret anterior aceito para rotação');

        foreach ([
            null,
            'lixo',
            InternoAuth::headerValue(str_repeat('c', 40), 'POST', $uri, $body, $agora),
            InternoAuth::headerValue(str_repeat('a', 40), 'POST', $uri, $body.' ', $agora),
            InternoAuth::headerValue(str_repeat('a', 40), 'POST', $uri, $body, $agora - 3600),
            InternoAuth::headerValue(str_repeat('a', 40), 'POST', $uri, $body, $agora - 120),
            InternoAuth::headerValue(str_repeat('a', 40), 'POST', '/int/v1/outro', $body, $agora),
        ] as $i => $header) {
            $r = InternoAuth::verify($req($header));
            $this->assertFalse($r['ok'], 'caso inválido '.$i);
            $this->assertSame(401, $r['status']);
            $this->assertSame(['error' => 'Não autorizado.', 'codigo' => 'nao_autorizado'], $r['body']);
        }

        // Assinatura válida para outro corpo não vale (corpo é vinculado no canonical).
        $r = InternoAuth::verify($req(InternoAuth::headerValue(str_repeat('a', 40), 'POST', $uri, '{"numero":"PED-2","token":"y"}', $agora), $body));
        $this->assertFalse($r['ok']);
        $this->assertSame(401, $r['status']);

        config(['expedicao_p4208.bff.secret' => '', 'expedicao_p4208.bff.secret_previous' => '']);
        $r = InternoAuth::verify($req(InternoAuth::headerValue(str_repeat('a', 40), 'POST', $uri, $body, $agora)));
        $this->assertFalse($r['ok']);
        $this->assertSame(503, $r['status']);
        $this->assertSame(['error' => 'Rastreamento indisponível.', 'codigo' => 'indisponivel'], $r['body']);
        // Sem bff.secret não cai no segredo do rate (propósitos distintos).
        config(['expedicao_p4208.rate.secret' => str_repeat('r', 40), 'expedicao_p4208.bff.secret' => '']);
        $r = InternoAuth::verify($req(InternoAuth::headerValue(str_repeat('a', 40), 'POST', $uri, $body, $agora)));
        $this->assertSame(503, $r['status']);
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
