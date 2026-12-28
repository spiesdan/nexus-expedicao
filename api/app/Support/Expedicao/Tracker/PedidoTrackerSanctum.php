<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// Tracker de cliente: resolve o Bearer como Sanctum PAT de Contact customer
// (tokenable Contact customer ou User type customer/contact com name = UUID
// do Contact, convenção Fleetbase) e só devolve o pedido da mesma company e
// do mesmo customer_uuid. Outro/inexistente => mesmo 404; inválido => 401;
// resposta allowlist com numero no topo, sem PII/GPS/meta/notas/ids internos.

namespace App\Support\Expedicao\Tracker;

use Fleetbase\FleetOps\Models\Contact;
use Fleetbase\FleetOps\Models\Order;
use Fleetbase\Models\User;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\PersonalAccessToken;

final class PedidoTrackerSanctum implements PedidoTrackerContrato
{
    private const UUID_RE = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i';

    /**
     * SEG-ZONA-03: o Contact resolvido para um PAT de User customer/contact
     * SEMPRE precisa ter `user_uuid = tokenable.uuid` (mesmo quando `pat->name`
     * traz o UUID do Contact). Assim um `name` adulterado não alcança pedido
     * de outro cliente da mesma company.
     *
     * @return array<string, string>
     */
    public static function criterioContatoUsuario(string $tokenableUuid, ?string $nomeUuid): array
    {
        $criterio = ['type' => 'customer', 'user_uuid' => $tokenableUuid];
        if ($nomeUuid !== null) {
            $criterio['uuid'] = $nomeUuid;
        }

        return $criterio;
    }

    public function consultar(string $bearer, string $id): array
    {
        try {
            $pat = PersonalAccessToken::findToken($bearer);
        } catch (\Throwable) {
            return ['status' => 503, 'corpo' => ['error' => 'Rastreamento indisponível.']];
        }
        if (!$pat instanceof PersonalAccessToken) {
            return $this->recusa(401);
        }
        if ($pat->expires_at !== null && $pat->expires_at->isPast()) {
            return $this->recusa(401);
        }

        $tokenable = $pat->tokenable;
        $contact = null;
        try {
            if ($tokenable instanceof Contact && (string) $tokenable->getAttribute('type') === 'customer') {
                $contact = Contact::query()
                    ->where('uuid', $tokenable->uuid)
                    ->where('type', 'customer')
                    ->first();
            } elseif ($tokenable instanceof User
                && in_array((string) $tokenable->getType(), ['customer', 'contact'], true)
                && (string) $tokenable->status === 'active'
                && $tokenable->deleted_at === null) {
                $nome = is_string($pat->name) && preg_match(self::UUID_RE, $pat->name) ? $pat->name : null;
                $query = Contact::query()
                    ->where('company_uuid', $tokenable->company_uuid);
                foreach (self::criterioContatoUsuario($tokenable->uuid, $nome) as $coluna => $valor) {
                    $query->where($coluna, $valor);
                }
                $contact = $query->first();
            }
        } catch (\Throwable) {
            return ['status' => 503, 'corpo' => ['error' => 'Rastreamento indisponível.']];
        }
        if (!$contact instanceof Contact || $contact->deleted_at !== null) {
            return $this->recusa(401);
        }
        $companyUuid = (string) $contact->company_uuid;
        if (!preg_match(self::UUID_RE, $companyUuid)) {
            return $this->recusa(401);
        }
        try {
            $empresaAtiva = DB::table('companies')
                ->where('uuid', $companyUuid)
                ->where('status', 'active')
                ->whereNull('suspended_at')
                ->whereNull('deleted_at')
                ->exists();
        } catch (\Throwable) {
            return ['status' => 503, 'corpo' => ['error' => 'Rastreamento indisponível.']];
        }
        if (!$empresaAtiva) {
            return $this->recusa(401);
        }

        try {
            $pedido = Order::query()
                ->where('company_uuid', $companyUuid)
                ->where('customer_uuid', $contact->uuid)
                ->where(function ($q) use ($id) {
                    $q->where('uuid', $id)
                        ->orWhere('public_id', $id)
                        ->orWhere('internal_id', $id);
                })
                ->first();
        } catch (\Throwable) {
            return ['status' => 503, 'corpo' => ['error' => 'Rastreamento indisponível.']];
        }
        if (!$pedido instanceof Order) {
            // Mesmo corpo para outro cliente/outra company/inexistente.
            return $this->recusa(404);
        }

        $quadro = self::quadroDePedido([
            'internal_id' => $pedido->internal_id,
            'public_id'   => $pedido->public_id,
            'uuid'        => $pedido->uuid,
            'status'      => $pedido->status,
            'updated_at'  => $pedido->updated_at,
        ]);
        if ($quadro === null) {
            return $this->recusa(404);
        }

        return ['status' => 200, 'corpo' => $quadro];
    }

    /**
     * Allowlist mínima da resposta do tracker (sem GPS/PII/payload/meta/notas,
     * sem ids internos/company, sem storage). Testada sem banco.
     *
     * @param array{internal_id?:mixed, public_id?:mixed, uuid?:mixed, status?:mixed, updated_at?:mixed} $pedido
     * @return array{numero:string, status:?string, atualizado_em:?string, eventos:list<never>}|null
     */
    public static function quadroDePedido(array $pedido): ?array
    {
        $numero = $pedido['internal_id'] ?? $pedido['public_id'] ?? $pedido['uuid'] ?? null;
        if (!is_string($numero) || $numero === '') {
            return null;
        }
        $status = $pedido['status'] ?? null;
        $status = is_string($status) ? $status : null;
        $atualizadoEm = null;
        $updated = $pedido['updated_at'] ?? null;
        if ($updated !== null && $updated !== '') {
            try {
                $atualizadoEm = $updated instanceof \DateTimeInterface
                    ? \Illuminate\Support\Carbon::instance($updated)->toIso8601String()
                    : \Illuminate\Support\Carbon::parse((string) $updated)->toIso8601String();
            } catch (\Throwable) {
                $atualizadoEm = null;
            }
        }

        return [
            'numero'        => $numero,
            'status'        => $status,
            'atualizado_em' => $atualizadoEm,
            'eventos'       => [],
        ];
    }

    /** @return array{status:int, corpo:array<string, mixed>} */
    private function recusa(int $status): array
    {
        return [
            'status' => $status,
            'corpo'  => ['error' => $status === 404 ? 'Not Found.' : 'Credencial inválida.'],
        ];
    }
}
