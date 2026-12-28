<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// A-03b: emite Sanctum PersonalAccessToken (só SHA-256 no banco, expires_at
// 15–30 min) para o usuário Fleetbase mapeado por users.uuid = sub, preso à
// company do claim e com habilidades fechadas (org/company/role/scope/jti).
// NÃO persiste papel/membership no Fleetbase (SEG-ZONA-01): o usuário mantém
// exatamente o papel que já tem. O alcance do PAT nexus-sso é decidido pelo
// RestrictNexusSsoToken + allowlist de rotas (EscopoTokenSso) e o upstream
// GatePersonalAccessToken é trocado por ExpedicaoGatePersonalAccessToken, que
// deixa passar apenas o PAT já validado por aquele middleware.

namespace App\Support\Expedicao\Sso;

use Fleetbase\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Laravel\Sanctum\PersonalAccessToken;

final class EmissorTokenSsoSanctum implements EmissorTokenSso
{
    public const TTL_MIN = 900;
    public const TTL_MAX = 1800;

    public function emitir(array $claims): array
    {
        $ttl = (int) config('expedicao.sso.token_ttl', 1200);
        if ($ttl < self::TTL_MIN || $ttl > self::TTL_MAX) {
            throw new SsoIndisponivelException('TTL do token SSO fora de 900..1800 s.');
        }

        $sub = $claims['sub'];
        $companyUuid = $claims['company_uuid'];
        $orgId = $claims['org_id'];

        try {
            $resultado = DB::transaction(function () use ($claims, $sub, $companyUuid, $orgId, $ttl) {
                $usuario = DB::table('users')
                    ->where('uuid', $sub)
                    ->where('company_uuid', $companyUuid)
                    ->where('status', 'active')
                    ->whereNull('deleted_at')
                    ->first();
                if (!$usuario) {
                    throw new SsoVinculoInvalidoException('usuario_inativo_ou_company_divergente');
                }

                $empresa = DB::table('companies')
                    ->where('uuid', $companyUuid)
                    ->where('status', 'active')
                    ->whereNull('suspended_at')
                    ->whereNull('deleted_at')
                    ->first();
                if (!$empresa) {
                    throw new SsoVinculoInvalidoException('company_inativa_ou_suspensa');
                }

                $membro = DB::table('company_users')
                    ->where('user_uuid', $sub)
                    ->where('company_uuid', $companyUuid)
                    ->where('status', 'active')
                    ->first();
                if (!$membro) {
                    throw new SsoVinculoInvalidoException('membership_ausente_ou_inativa');
                }

                /** @var User|null $userModel */
                $userModel = User::withoutGlobalScopes()->where('uuid', $sub)->first();
                if (!$userModel instanceof User) {
                    throw new SsoVinculoInvalidoException('identidade_nao_resolvida');
                }

                $abilities = [
                    'nexus-sso',
                    'nexus-org:' . $orgId,
                    'nexus-company:' . $companyUuid,
                    'nexus-role:' . $claims['role'],
                ];
                foreach ($claims['scope'] as $escopo) {
                    $abilities[] = 'nexus-scope:' . $escopo;
                }
                $abilities[] = 'nexus-jti:' . $claims['jti'];

                // Limpa tokens expirados deste usuário (nunca os vigentes de outras sessões).
                $agora = now();
                PersonalAccessToken::query()
                    ->where('tokenable_type', $userModel->getMorphClass())
                    ->where('tokenable_id', $userModel->uuid)
                    ->where('name', 'like', 'nexus-sso:%')
                    ->whereNotNull('expires_at')
                    ->where('expires_at', '<=', $agora)
                    ->delete();

                $novo = $userModel->createToken(
                    'nexus-sso:' . $orgId . ':' . $claims['role'],
                    $abilities,
                    $agora->copy()->addSeconds($ttl)
                );

                return [
                    'token'      => $novo->plainTextToken,
                    'expires_in' => $ttl,
                ];
            });
        } catch (SsoVinculoInvalidoException|SsoIndisponivelException $e) {
            throw $e;
        } catch (\Throwable $e) {
            Log::error('expedicao.sso.emissao_falhou', ['erro' => get_class($e)]);
            throw new SsoIndisponivelException('Falha ao emitir token SSO.');
        }

        // Log só de metadados; nunca o token/asserção.
        Log::info('expedicao.sso.token_emitido', [
            'org_id'       => $orgId,
            'company_uuid' => $companyUuid,
            'sub'          => $sub,
            'role'         => $claims['role'],
            'jti'          => $claims['jti'],
            'kid'          => $claims['kid'] ?? null,
            'expires_in'   => $resultado['expires_in'],
        ]);

        return $resultado;
    }
}
