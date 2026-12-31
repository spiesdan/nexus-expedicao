<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 — flags por org).

namespace App\Models\Expedicao\P4209;

use Illuminate\Database\Eloquent\Model;

/**
 * Flag de módulo (P7) por organização. Ausência de linha = padrão do catálogo
 * (desligada).
 *
 * @property int $id
 * @property string $company_uuid
 * @property string $flag
 * @property bool $habilitada
 * @property string|null $atualizado_por_uuid
 */
class FlagOrganizacao extends Model
{
    protected $table = 'expedicao_p4209_flags';

    protected $fillable = [
        'company_uuid',
        'flag',
        'habilitada',
        'atualizado_por_uuid',
    ];

    protected $casts = [
        'habilitada' => 'boolean',
    ];
}
