<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 — settings/flags).

namespace App\Models\Expedicao\P4209;

use Illuminate\Database\Eloquent\Model;

/**
 * Override de uma configuração do catálogo fechado para uma organização.
 *
 * @property int $id
 * @property string $company_uuid
 * @property string $categoria
 * @property string $chave
 * @property mixed $valor
 * @property string|null $atualizado_por_uuid
 */
class ConfiguracaoOrganizacao extends Model
{
    protected $table = 'expedicao_p4209_configuracoes';

    protected $fillable = [
        'company_uuid',
        'categoria',
        'chave',
        'valor',
        'atualizado_por_uuid',
    ];

    protected $casts = [
        'valor' => 'array',
    ];
}
