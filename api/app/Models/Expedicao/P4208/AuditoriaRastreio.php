<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-08 — auditoria).

namespace App\Models\Expedicao\P4208;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/**
 * Trilha append-only do rastreio (criação/revogação de link, consultas live e
 * públicas resumidas). Update/delete lançam LogicException.
 *
 * @property int $id
 * @property string $uuid
 * @property string $company_uuid
 * @property string $acao
 * @property string $recurso
 * @property string|null $recurso_id
 * @property string $ator_tipo
 * @property string|null $ator_uuid
 * @property mixed $detalhes
 * @property \Illuminate\Support\Carbon $criado_em
 */
class AuditoriaRastreio extends Model
{
    protected $table = 'expedicao_p4208_auditoria';

    public $timestamps = false;

    protected $fillable = [
        'uuid',
        'company_uuid',
        'acao',
        'recurso',
        'recurso_id',
        'ator_tipo',
        'ator_uuid',
        'detalhes',
        'criado_em',
    ];

    protected $casts = [
        'detalhes'  => 'array',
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
            throw new \LogicException('Auditoria de rastreio é append-only.');
        });

        static::deleting(function () {
            throw new \LogicException('Auditoria de rastreio é append-only.');
        });
    }
}
