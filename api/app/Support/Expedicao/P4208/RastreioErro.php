<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-08 — rastreio/portal).
// Erro de contrato do rastreio (status HTTP, código estável e erros por campo).

namespace App\Support\Expedicao\P4208;

class RastreioErro extends \RuntimeException
{
    /**
     * @param array<string, string> $erros
     */
    public function __construct(
        string $mensagem,
        public readonly int $status,
        public readonly string $codigo,
        public readonly array $erros = [],
        public readonly ?int $retryAfter = null
    ) {
        parent::__construct($mensagem);
    }
}
