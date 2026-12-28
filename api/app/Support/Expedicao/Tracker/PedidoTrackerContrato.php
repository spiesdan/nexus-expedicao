<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// Contrato do resolvedor do tracker de cliente (injetável para teste do
// controller sem MySQL no CI da zona).

namespace App\Support\Expedicao\Tracker;

interface PedidoTrackerContrato
{
    /**
     * @return array{status:int, corpo:array<string, mixed>}
     */
    public function consultar(string $bearer, string $id): array;
}
