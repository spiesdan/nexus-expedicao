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

    public function test_allowlist_negativa_v1_alem_de_orders_e_tracker(): void
    {
        $viewer = EscopoTokenSso::analisar($this->abilities('viewer', ['expedicao:read']));
        $agent = EscopoTokenSso::analisar($this->abilities('agent', ['expedicao:read', 'expedicao:write', 'expedicao:dispatch']));
        $manager = EscopoTokenSso::analisar($this->abilities('manager', ['expedicao:read', 'expedicao:write', 'expedicao:dispatch', 'expedicao:manage']));

        // Rotas /v1 perigosas do FleetOps/core negadas mesmo para manager.
        $negadas = [
            ['GET', 'v1/drivers'],
            ['GET', 'v1/contacts'],
            ['GET', 'v1/customers'],
            ['GET', 'v1/vehicles'],
            ['GET', 'v1/places'],
            ['GET', 'v1/issues'],
            ['GET', 'v1/fuel-reports'],
            ['GET', 'v1/devices'],
            ['GET', 'v1/sensors'],
            ['POST', 'v1/drivers'],
            ['PUT', 'v1/contacts/abc'],
            ['PATCH', 'v1/contacts/abc'],
            ['DELETE', 'v1/vehicles/abc'],
            ['DELETE', 'v1/drivers/abc'],
            ['DELETE', 'v1/contacts/abc'],
            ['POST', 'v1/chat-channels'],
            ['POST', 'v1/vehicles'],
            ['POST', 'v1/issues'],
            ['POST', 'v1/work-orders'],
            ['POST', 'v1/orders/abc/start'],
            ['POST', 'v1/orders/abc/complete'],
            ['POST', 'v1/orders/abc/decline'],
            ['GET', 'v1/orders/abc/tracker'],
            ['GET', 'v1/expedicao/orders/abc/tracker'],
            ['GET', 'v1/orders/abc/extra'],
            ['DELETE', 'v1/orders'],
            ['POST', 'v1/reports/export'],
            ['GET', 'v1/reports/abc'],
            ['GET', 'v1/proofs/abc'],
            ['GET', 'v1/positions/abc'],
            ['GET', 'v1/documents/abc'],
        ];
        foreach ([$viewer, $agent, $manager] as $token) {
            foreach ($negadas as [$metodo, $caminho]) {
                $this->assertFalse(
                    EscopoTokenSso::permitir($token, $metodo, $caminho),
                    "não deveria permitir {$metodo} {$caminho}"
                );
            }
        }

        // Traversal/encoding/query suja e barra dupla negam mesmo em rota permitida.
        foreach ([
            'v1/../int/v1/expedicao/sso/exchange',
            '/v1/../int/v1/users',
            'v1/orders/../../int/v1/users',
            'v1//orders',
            'v1/orders/abc/../../drivers',
            'v1/orders/%2e%2e/int',
            'v1/orders/abc%2f..%2f..%2fdrivers',
            'v1/orders//abc',
            'v1/orders/abc%3f../int',
        ] as $caminho) {
            $this->assertFalse(EscopoTokenSso::permitir($manager, 'GET', $caminho), "não deveria permitir {$caminho}");
            $this->assertFalse(EscopoTokenSso::permitir($manager, 'POST', $caminho), "não deveria permitir POST {$caminho}");
        }

        // Query legítima em rota permitida continua passando (path normalizado).
        $this->assertTrue(EscopoTokenSso::permitir($viewer, 'GET', 'v1/orders?limit=50'));
        $this->assertTrue(EscopoTokenSso::permitir($manager, 'PATCH', 'v1/orders/abc'));
    }
}
