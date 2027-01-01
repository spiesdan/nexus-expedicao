<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-08 — rastreio/portal).

namespace App\Models\Expedicao\P4208;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/**
 * Link público de rastreio de um pedido (escopado por company_uuid).
 * token_hash/PIN são segredos em hash; nunca expostos em listagem/auditoria.
 *
 * @property int $id
 * @property string $uuid
 * @property string $company_uuid
 * @property string $order_uuid
 * @property string $numero
 * @property string $token_hash
 * @property string|null $pin_hash
 * @property bool $exigir_pin
 * @property bool $expor_provas
 * @property \Illuminate\Support\Carbon $expira_em
 * @property \Illuminate\Support\Carbon|null $revogado_em
 * @property string $criado_por_tipo
 * @property string|null $criado_por_uuid
 * @property int $consultas
 * @property \Illuminate\Support\Carbon|null $ultima_consulta_em
 */
class LinkRastreio extends Model
{
    protected $table = 'expedicao_p4208_links';

    protected $fillable = [
        'uuid',
        'company_uuid',
        'order_uuid',
        'numero',
        'token_hash',
        'pin_hash',
        'exigir_pin',
        'expor_provas',
        'expira_em',
        'revogado_em',
        'criado_por_tipo',
        'criado_por_uuid',
        'consultas',
        'ultima_consulta_em',
    ];

    protected $casts = [
        'exigir_pin'         => 'boolean',
        'expor_provas'       => 'boolean',
        'expira_em'          => 'datetime',
        'revogado_em'        => 'datetime',
        'consultas'          => 'integer',
        'ultima_consulta_em' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $model) {
            if (empty($model->uuid)) {
                $model->uuid = (string) Str::uuid();
            }
        });
    }

    public function ativo(?\DateTimeInterface $agora = null): bool
    {
        $agora ??= now();

        return $this->revogado_em === null && $this->expira_em !== null && $this->expira_em->greaterThan($agora);
    }
}
