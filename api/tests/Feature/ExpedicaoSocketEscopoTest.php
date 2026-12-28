<?php

namespace Tests\Feature;

use App\Support\Expedicao\Socket\ChannelAuthorizer as ExpedicaoChannelAuthorizer;
use Fleetbase\Support\SocketCluster\ChannelAuthorizer;
use Fleetbase\Support\SocketCluster\SocketChannelRegistry;
use Fleetbase\Support\SocketCluster\SocketPrincipal;
use Tests\TestCase;

/**
 * Z2/ADV-SOCK-P01: company.* não é mais decidido localmente pelo cid/cpid
 * (cid=organizations.id não assina company.<org_id>); a API só autoriza
 * Company real/ativa com uuid === principal.cid (uuid ou public_id no canal).
 * Demais canais próprios (api.<sub>, user.<id>, driver.<id>, install.*) seguem
 * locais.
 */
class ExpedicaoSocketEscopoTest extends TestCase
{
    private function principal(string $kind, string $cid, ?string $cpid = null, array $ids = []): SocketPrincipal
    {
        return new SocketPrincipal(
            kind: $kind,
            sub: $kind === 'api' ? 'cred-1' : 'user-1',
            cid: $cid,
            cpid: $cpid,
            ids: $ids,
            jti: null,
            exp: time() + 600,
        );
    }

    public function test_binding_usa_authorizer_da_app_e_registry_tem_resolver_company(): void
    {
        $authorizer = app(ChannelAuthorizer::class);
        $this->assertInstanceOf(ExpedicaoChannelAuthorizer::class, $authorizer);
        $this->assertNotNull(app(SocketChannelRegistry::class)->resolve('company'));
    }

    public function test_company_nao_e_canal_local_para_user_ou_api(): void
    {
        $user = $this->principal('user', 'company-uuid-1', 'company_pub_1', ['user-uuid-1']);
        $api = $this->principal('api', 'company-uuid-1', 'company_pub_1', ['user-uuid-1']);
        foreach ([$user, $api] as $p) {
            $this->assertFalse(ExpedicaoChannelAuthorizer::isSelfChannel($p, 'company.company-uuid-1'));
            $this->assertFalse(ExpedicaoChannelAuthorizer::isSelfChannel($p, 'company.company_pub_1'));
        }
        // Canais próprios continuam locais.
        $this->assertTrue(ExpedicaoChannelAuthorizer::isSelfChannel($api, 'api.cred-1'));
        $this->assertTrue(ExpedicaoChannelAuthorizer::isSelfChannel($user, 'user.user-uuid-1'));
        $this->assertTrue(ExpedicaoChannelAuthorizer::isSelfChannel($user, 'install.company-uuid-1.fleetops'));
        $this->assertTrue(ExpedicaoChannelAuthorizer::isSelfChannel(
            $this->principal('driver', 'company-uuid-1', null, ['driver-1']),
            'driver.driver-1'
        ));
    }

    public function test_company_exige_company_real_ativa_e_cid_igual_ao_uuid(): void
    {
        $orgId = '0a000000-0000-4000-8000-000000000001';
        $companyUuid = 'a0000000-0000-4000-8000-000000000001';
        $pOrg = $this->principal('api', $orgId);
        $pReal = $this->principal('api', $companyUuid);

        $ativa = (object) ['uuid' => $companyUuid, 'public_id' => 'company_pub_a', 'status' => 'active', 'suspended_at' => null, 'deleted_at' => null];
        // cid=organizations.id nunca assina company.<company_uuid> nem company.<org_id>.
        $this->assertFalse(ExpedicaoChannelAuthorizer::companyPermitido($pOrg, $ativa));
        // Sem Company real com uuid=org_id (lookup devolve null), nega.
        $this->assertFalse(ExpedicaoChannelAuthorizer::companyPermitido($pOrg, null));
        // company_uuid real e ativa permite; pública/ativa idem pela mesma Company.
        $this->assertTrue(ExpedicaoChannelAuthorizer::companyPermitido($pReal, $ativa));
        // Empresa suspensa/inativa/apagada ou outra company nega.
        $this->assertFalse(ExpedicaoChannelAuthorizer::companyPermitido($pReal, (object) ['uuid' => $companyUuid, 'status' => 'suspended']));
        $this->assertFalse(ExpedicaoChannelAuthorizer::companyPermitido($pReal, (object) ['uuid' => $companyUuid, 'status' => 'active', 'suspended_at' => '2026-12-28 00:00:00']));
        $this->assertFalse(ExpedicaoChannelAuthorizer::companyPermitido($pReal, (object) ['uuid' => $companyUuid, 'status' => 'active', 'deleted_at' => '2026-12-28 00:00:00']));
        $this->assertFalse(ExpedicaoChannelAuthorizer::companyPermitido($pReal, (object) ['uuid' => 'b0000000-0000-4000-8000-000000000002', 'status' => 'active']));
        $this->assertFalse(ExpedicaoChannelAuthorizer::companyPermitido($pReal, null));
    }
}
