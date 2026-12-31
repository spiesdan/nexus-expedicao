<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 — auditoria).

namespace App\Models\Expedicao\P4209;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/**
 * Trilha de auditoria append-only de settings/flags por organização.
 *
 * Sem updated_at e sem update/delete: qualquer tentativa de alterar ou remover
 * uma linha lança LogicException (a trilha é imutável).
 *
 * @property int $id
 * @property string $uuid
 * @property string $company_uuid
 * @property string $ator_tipo
 * @property string|null $ator_uuid
 * @property string $acao
 * @property string $recurso
 * @property mixed $antes
 * @property mixed $depois
 * @property \Illuminate\Support\Carbon $criado_em
 */
class AuditoriaConfiguracao extends Model
{
    protected $table = 'expedicao_p4209_auditoria';

    public $timestamps = false;

    protected $fillable = [
        'uuid',
        'company_uuid',
        'ator_tipo',
        'ator_uuid',
        'acao',
        'recurso',
        'antes',
        'depois',
        'criado_em',
    ];

    protected $casts = [
        'antes' => 'array',
        'depois' => 'array',
        'criado_em' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $model) {
            if (empty($model->uuid)) {
                $model->uuid = (string) Str::uuid();
            }
            if (empty($model->criado_em)) {
                $model->criado_em = now();
            }
        });

        static::updating(function () {
            throw new \LogicException('Auditoria de configurações é append-only.');
        });

        static::deleting(function () {
            throw new \LogicException('Auditoria de configurações é append-only.');
        });
    }
}
