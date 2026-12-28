<?php

namespace Tests\Unit\Support\Expedicao\Sso;

use App\Support\Expedicao\Sso\EscopoTokenSso;
use PHPUnit\Framework\TestCase;

/** A-03b: escopo do token curto SSO (habilidades nexus-sso) — decisão pura. */
class EscopoTokenSsoTest extends TestCase
{
    private const ORG = '0a000000-0000-4000-8000-0000000000aa';
    private const COMPANY = 'a0000000-0000-4000-8000-000000000001';
    private const JTI = 'f0000000-0000-4000-8000-000000000001';

    private function abilities(string $role, array $scopes): array
    {
        $a = ['nexus-sso', 'nexus-org:'.self::ORG, 'nexus-company:'.self::COMPANY, 'nexus-role:'.$role, 'nexus-jti:'.self::JTI];
        foreach ($scopes as $s) {
            $a[] = 'nexus-scope:'.$s;
        }

        return $a;
    }

    public function test_analisar_valida_e_recusa_escopo_incompativel(): void
    {
        $ok = EscopoTokenSso::analisar($this->abilities('viewer', ['expedicao:read']));
        $this->assertSame('viewer', $ok['role']);
        $this->assertSame('expedicao:read', $ok['scopes'][0]);
        $this->assertNull(EscopoTokenSso::analisar($this->abilities('viewer', ['expedicao:read', 'expedicao:write'])));
        $this->assertNull(EscopoTokenSso::analisar(['nexus-sso', 'nexus-scope:expedicao:read']));
        $this->assertNull(EscopoTokenSso::analisar(['*']));
    }

    public function test_permissoes_por_metodo_rota_e_escopo(): void
    {
        $viewer = EscopoTokenSso::analisar($this->abilities('viewer', ['expedicao:read']));
        $agent = EscopoTokenSso::analisar($this->abilities('agent', ['expedicao:read', 'expedicao:write', 'expedicao:dispatch']));
        $manager = EscopoTokenSso::analisar($this->abilities('manager', ['expedicao:read', 'expedicao:write', 'expedicao:dispatch', 'expedicao:manage']));

        $this->assertTrue(EscopoTokenSso::permitir($viewer, 'GET', 'v1/orders/abc'));
        $this->assertFalse(EscopoTokenSso::permitir($viewer, 'POST', 'v1/orders/abc/publish'));
        $this->assertTrue(EscopoTokenSso::permitir($agent, 'POST', 'v1/orders'));
        $this->assertTrue(EscopoTokenSso::permitir($agent, 'POST', 'v1/orders/abc/dispatch'));
        $this->assertFalse(EscopoTokenSso::permitir($agent, 'POST', 'v1/orders/abc/publish'));
        $this->assertTrue(EscopoTokenSso::permitir($manager, 'POST', 'v1/orders/abc/publish'));
        $this->assertTrue(EscopoTokenSso::permitir($manager, 'DELETE', 'v1/orders/abc'));
        $this->assertFalse(EscopoTokenSso::permitir($agent, 'DELETE', 'v1/orders/abc'));

        // Token SSO nunca alcança /int/**, health, source/legal, oauth, console ou socket.
        foreach (['int/v1/expedicao/sso/exchange', 'int/v1/users', 'health', 'source', 'oauth/token', 'socket/auth'] as $caminho) {
            $this->assertFalse(EscopoTokenSso::permitir($manager, 'GET', $caminho), "não deveria alcançar {$caminho}");
            $this->assertFalse(EscopoTokenSso::permitir($manager, 'POST', $caminho), "não deveria alcançar {$caminho}");
        }
    }
}
