<?php

namespace App\Models\Expedicao\P4204;

use Illuminate\Database\Eloquent\Model;

class Turno extends Model
{
    protected $table = 'expedicao_p4204_turnos';
    protected $fillable = ['uuid', 'company_uuid', 'motorista_uuid', 'inicio_em', 'fim_em', 'status', 'publicado_em', 'iniciado_em', 'concluido_em', 'cancelado_em', 'cancelado_motivo', 'titulo', 'notas', 'alteracao_pendente', 'visto_em', 'versao', 'criado_por_tipo', 'criado_por_uuid'];
    protected $casts = ['alteracao_pendente' => 'array', 'versao' => 'integer'];
}
