<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-08 — auditoria).
// Gravação/consultoria da trilha append-only, sempre escopada por company.

namespace App\Support\Expedicao\P4208;

use App\Models\Expedicao\P4208\AuditoriaRastreio;

final class RastreioAuditoria
{
    /**
     * @param array{tipo:string, uuid:?string} $ator
     * @param array<string, mixed>|null        $detalhes redigidos (nunca token/PIN/IP em claro)
     */
    public static function registrar(string $company, string $acao, string $recurso, ?string $recursoId, array $ator, ?array $detalhes = null): void
    {
        AuditoriaRastreio::query()->create([
            'company_uuid' => $company,
            'acao'         => $acao,
            'recurso'      => $recurso,
            'recurso_id'   => $recursoId,
            'ator_tipo'    => (string) ($ator['tipo'] ?? 'api_key'),
            'ator_uuid'    => $ator['uuid'] ?? null,
            'detalhes'     => $detalhes,
        ]);
    }

    /**
     * @return array{itens: array<int, array<string, mixed>>, total: int}
     */
    public static function listar(string $company, int $limite, ?string $cursor): array
    {
        $max = max(1, (int) config('expedicao_p4208.auditoria_limite_max', 200));
        $limite = max(1, min($max, $limite));
        $query = AuditoriaRastreio::query()->where('company_uuid', $company);
        $total = (int) (clone $query)->count();
        if ($cursor !== null) {
            $dados = RastreioUtil::cursorDecodificar($cursor);
            if (!is_array($dados) || !isset($dados['id']) || !is_numeric($dados['id'])) {
                throw new RastreioErro('Cursor inválido.', 422, 'cursor_invalido');
            }
            $query->where('id', '<', (int) $dados['id']);
        }
        $modelos = $query->orderByDesc('id')->limit($limite + 1)->get();
        $temMais = $modelos->count() > $limite;
        $modelos = $modelos->take($limite);
        $itens = $modelos->map(fn (AuditoriaRastreio $a) => [
            'id'                 => $a->uuid,
            'acao'               => $a->acao,
            'recurso'            => $a->recurso,
            'recurso_id'         => $a->recurso_id,
            'ator_tipo'          => $a->ator_tipo,
            'ator_uuid'          => $a->ator_uuid,
            'criado_em'          => RastreioUtil::iso($a->criado_em),
            'detalhes_redigidos' => $a->detalhes ?? [],
        ])->all();
        $ultimo = $modelos->last();
        $proximo = $temMais && $ultimo instanceof AuditoriaRastreio ? RastreioUtil::cursorCodificar(['id' => (int) $ultimo->id]) : null;

        return ['itens' => $itens, 'total' => $total, 'proximo_cursor' => $proximo];
    }
}
