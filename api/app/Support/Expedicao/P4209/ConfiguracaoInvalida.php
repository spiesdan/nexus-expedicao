<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 — settings/flags).

namespace App\Support\Expedicao\P4209;

use RuntimeException;

/**
 * Payload de settings/flags fora do catálogo ou inválido (vira 422 no controller).
 */
class ConfiguracaoInvalida extends RuntimeException
{
    /** @param array<string, mixed> $erros */
    public function __construct(
        string $mensagem,
        public readonly string $codigo = 'configuracao_invalida',
        public readonly array $erros = [],
    ) {
        parent::__construct($mensagem);
    }
}
