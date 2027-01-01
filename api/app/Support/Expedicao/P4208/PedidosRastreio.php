<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-08 — rastreio/portal).
// Resolução de pedido sempre dentro da company da sessão + regras de "em rota".

namespace App\Support\Expedicao\P4208;

use Illuminate\Support\Facades\DB;

final class PedidosRastreio
{
    public static function resolver(string $company, string $id): ?object
    {
        if ($company === '' || $id === '') {
            return null;
        }
        $id = trim($id);
        if (strlen($id) > 191) {
            return null;
        }

        return DB::table('orders')
            ->where('company_uuid', $company)
            ->whereNull('deleted_at')
            ->where(function ($q) use ($id) {
                $q->where('uuid', $id)->orWhere('public_id', $id)->orWhere('internal_id', $id);
            })
            ->first();
    }

    public static function statusEmRota(?string $status): bool
    {
        $status = (string) $status;
        $permitidos = array_map('strval', (array) config('expedicao_p4208.status_em_rota', ['dispatched', 'started']));

        return $status !== '' && in_array($status, $permitidos, true);
    }

    public static function emRota(object $pedido): bool
    {
        return self::statusEmRota(isset($pedido->status) ? (string) $pedido->status : null)
            && !empty($pedido->driver_assigned_uuid);
    }

    public static function numero(object $pedido): ?string
    {
        foreach (['internal_id', 'public_id'] as $coluna) {
            $valor = $pedido->{$coluna} ?? null;
            if (is_string($valor) && trim($valor) !== '') {
                return trim($valor);
            }
        }

        return null;
    }
}
