<?php

namespace App\Support\Expedicao\P4204;

use App\Models\Expedicao\P4204\Auditoria;

final class AuditoriaRegistro
{
    public static function emitir(string $company, array $ator, string $acao, string $recurso, ?string $recursoId, ?array $antes = null, ?array $depois = null): void
    {
        Auditoria::query()->create([
            'company_uuid' => $company,
            'ator_tipo'    => (string) ($ator['tipo'] ?? 'usuario'),
            'ator_uuid'    => isset($ator['uuid']) && is_string($ator['uuid']) ? $ator['uuid'] : null,
            'acao'         => $acao,
            'recurso'      => $recurso,
            'recurso_id'   => $recursoId,
            'antes'        => $antes,
            'depois'       => $depois,
            'criado_em'    => gmdate('Y-m-d H:i:s'),
        ]);
    }
}
