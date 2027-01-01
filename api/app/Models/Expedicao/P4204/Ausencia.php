<?php

namespace App\Models\Expedicao\P4204;

use Illuminate\Database\Eloquent\Model;

class Ausencia extends Model
{
    protected $table = 'expedicao_p4204_ausencias';
    protected $fillable = ['uuid', 'company_uuid', 'motorista_uuid', 'de', 'ate', 'status', 'motivo', 'motivo_recusa', 'criado_por_tipo', 'criado_por_uuid', 'revisado_em', 'revisado_por_uuid'];
}
