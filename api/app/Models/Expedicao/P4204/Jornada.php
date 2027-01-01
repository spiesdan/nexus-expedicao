<?php

namespace App\Models\Expedicao\P4204;

use Illuminate\Database\Eloquent\Model;

class Jornada extends Model
{
    protected $table = 'expedicao_p4204_jornadas';
    protected $fillable = ['uuid', 'company_uuid', 'motorista_uuid', 'turno_uuid', 'inicio_em', 'fim_em', 'origem', 'criado_por_tipo', 'criado_por_uuid'];
}
