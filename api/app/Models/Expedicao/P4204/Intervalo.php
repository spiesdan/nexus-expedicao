<?php

namespace App\Models\Expedicao\P4204;

use Illuminate\Database\Eloquent\Model;

class Intervalo extends Model
{
    protected $table = 'expedicao_p4204_intervalos';
    protected $fillable = ['uuid', 'company_uuid', 'motorista_uuid', 'turno_uuid', 'inicio_em', 'fim_em', 'duracao_prevista_min', 'cancelado_em', 'origem', 'criado_por_tipo', 'criado_por_uuid'];
}
