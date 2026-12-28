<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).

namespace App\Support\Expedicao\Sso;

use RuntimeException;

final class SsoVinculoInvalidoException extends RuntimeException
{
    public function __construct(public readonly string $motivo = 'vinculo_invalido')
    {
        parent::__construct('Vínculo de identidade inválido.');
    }
}
