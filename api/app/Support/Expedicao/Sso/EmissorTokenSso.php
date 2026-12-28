<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// A-03b: emissão do token curto (15–30 min) de usuário Fleetbase a partir dos
// claims já verificados da asserção Nexus. Interface para teste do controller
// sem banco (CI da zona roda phpunit sem MySQL).

namespace App\Support\Expedicao\Sso;

interface EmissorTokenSso
{
    /**
     * @param array{iss:string, aud:string, sub:string, company_uuid:string, org_id:string, role:string, scope:list<string>, jti:string, iat:int, nbf:int, exp:int, kid:string, alg:string} $claims
     * @return array{token:string, expires_in:int}
     *
     * @throws SsoVinculoInvalidoException quando usuário/company/membership não atendem ao vínculo
     * @throws SsoIndisponivelException em falha de infraestrutura/config
     */
    public function emitir(array $claims): array;
}
