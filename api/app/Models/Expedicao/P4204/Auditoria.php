<?php

namespace App\Models\Expedicao\P4204;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/**
 * Trilha append-only do módulo Turnos/Horas. Update/delete lançam
 * LogicException; no MySQL há também trigger BEFORE UPDATE/DELETE.
 */
class Auditoria extends Model
{
    protected $table = 'expedicao_p4204_auditoria';
    public $timestamps = false;

    protected $fillable = ['uuid', 'company_uuid', 'ator_tipo', 'ator_uuid', 'acao', 'recurso', 'recurso_id', 'antes', 'depois', 'criado_em'];
    protected $casts = ['antes' => 'array', 'depois' => 'array'];

    protected static function booted(): void
    {
        static::creating(function (self $model) {
            if (empty($model->uuid)) {
                $model->uuid = (string) Str::uuid();
            }
        });
        static::updating(function () {
            throw new \LogicException('Auditoria P4.2-04 é append-only.');
        });
        static::deleting(function () {
            throw new \LogicException('Auditoria P4.2-04 é append-only.');
        });
    }
}
