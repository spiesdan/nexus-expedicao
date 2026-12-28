<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// Z2/ADV-SOCK-P01: fecha o atalho local de company.* para tokens user/api e
// deixa CoreChannelResolvers::company decidir com o banco (Company real/ativa,
// uuid ou public_id igual ao id do canal e company->uuid === principal.cid).
// Demais canais próprios (api.<sub>, user.<id>, driver.<id>, install.*) seguem
// locais. O upstream packages/core-api é submódulo fixado e não é editado.

namespace App\Support\Expedicao\Socket;

use Fleetbase\Models\Company;
use Fleetbase\Support\SocketCluster\ChannelAuthorizer as BaseChannelAuthorizer;
use Fleetbase\Support\SocketCluster\ModelChannelResolver;
use Fleetbase\Support\SocketCluster\SocketPrincipal;

class ChannelAuthorizer extends BaseChannelAuthorizer
{
    /**
     * Mesmos canais próprios do upstream, exceto company.* (que agora sempre
     * passa pelo resolver da API, nunca pelo atalho do cid/cpid).
     */
    public static function isSelfChannel(SocketPrincipal $principal, string $channel): bool
    {
        $own = [];

        if ($principal->kind === 'api') {
            $own[] = 'api.' . $principal->sub;
        }

        foreach ($principal->ids as $id) {
            $own[] = 'user.' . $id;
            $own[] = 'driver.' . $id;
        }

        if (in_array($channel, array_filter($own, fn ($name) => !str_ends_with($name, '.')), true)) {
            return true;
        }

        return $principal->kind === 'user'
            && $principal->cid !== null
            && (str_starts_with($channel, 'install.' . $principal->cid . '.') || str_starts_with($channel, 'uninstall.' . $principal->cid . '.'));
    }

    /**
     * Resolver de `company.{uuid|public_id}`: exige Company real (uuid ou
     * public_id iguais ao id do canal), ativa e com company->uuid igual ao
     * cid do principal. cid=organizations.id nunca casa com Company.
     */
    public static function company(SocketPrincipal $principal, string $id): bool
    {
        if (!$principal->isCompanyScoped() || $principal->cid === null || $id === '') {
            return false;
        }

        $company = Company::on(ModelChannelResolver::connection($principal))
            ->setEagerLoads([])
            ->where(function ($query) use ($id) {
                $query->where('uuid', $id)->orWhere('public_id', $id);
            })
            ->first();

        return static::companyPermitido($principal, $company);
    }

    /**
     * Decisão pura (testável sem banco) sobre uma Company já carregada.
     */
    public static function companyPermitido(SocketPrincipal $principal, ?object $company): bool
    {
        if (!$principal->isCompanyScoped() || $principal->cid === null || $company === null) {
            return false;
        }
        if ((string) ($company->uuid ?? '') !== (string) $principal->cid) {
            return false;
        }
        $attributes = method_exists($company, 'getAttributes') ? $company->getAttributes() : (array) $company;
        if (array_key_exists('status', $attributes) && (string) $attributes['status'] !== 'active') {
            return false;
        }
        if (array_key_exists('suspended_at', $attributes) && $attributes['suspended_at'] !== null) {
            return false;
        }
        if (array_key_exists('deleted_at', $attributes) && $attributes['deleted_at'] !== null) {
            return false;
        }

        return true;
    }
}
