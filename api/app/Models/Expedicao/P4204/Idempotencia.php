<?php

namespace App\Models\Expedicao\P4204;

use Illuminate\Database\Eloquent\Model;

class Idempotencia extends Model
{
    protected $table = 'expedicao_p4204_idempotencia';
    public $timestamps = false;
    protected $fillable = ['company_uuid', 'key_hash', 'metodo', 'caminho', 'hash_corpo', 'estado', 'status_resposta', 'corpo_resposta', 'criado_em', 'expira_em'];
}
