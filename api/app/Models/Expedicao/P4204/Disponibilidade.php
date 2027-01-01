<?php

namespace App\Models\Expedicao\P4204;

use Illuminate\Database\Eloquent\Model;

class Disponibilidade extends Model
{
    protected $table = 'expedicao_p4204_disponibilidade';
    protected $fillable = ['company_uuid', 'motorista_uuid', 'timezone', 'semanal', 'pedido', 'pedido_status', 'pedido_enviado_em', 'pedido_revisado_em', 'pedido_motivo_recusa', 'pedido_revisado_por_uuid', 'atualizado_por_uuid'];
    protected $casts = ['semanal' => 'array', 'pedido' => 'array'];
}
