<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 — settings/flags).

namespace App\Support\Expedicao\P4209;

use RuntimeException;

/**
 * Categoria ou flag fora do catálogo fechado (vira 404 no controller).
 */
class RecursoNaoEncontrado extends RuntimeException
{
    public function __construct(
        string $mensagem,
        public readonly string $codigo = 'recurso_nao_encontrado',
    ) {
        parent::__construct($mensagem);
    }
}
