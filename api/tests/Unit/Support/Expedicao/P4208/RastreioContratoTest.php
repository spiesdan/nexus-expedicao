<?php

namespace Tests\Unit\Support\Expedicao\P4208;

use App\Support\Expedicao\P4208\PedidosRastreio;
use App\Support\Expedicao\P4208\RastreioUtil;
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
        $this->assertStringStartsWith('pbkdf2$10000$', $hash);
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

    public function test_logo_url_limpa_recusa_userinfo_e_query_secreta(): void
    {
        $this->assertTrue(RastreioUtil::urlLogoValida('https://cdn.exemplo.test/logo.png?v=2'));
        foreach ([
            'http://cdn.exemplo.test/logo.png',
            'https://u:p@cdn.exemplo.test/logo.png',
            'https://cdn.exemplo.test/logo.png?token=abc',
            'https://cdn.exemplo.test/logo.png?signature=abc',
            'javascript:alert(1)',
        ] as $url) {
            $this->assertFalse(RastreioUtil::urlLogoValida($url), "aceitou logo inválida: {$url}");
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
