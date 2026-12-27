<?php

// Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
// P6/G2: checklist das refs G2_* aceitas pela zona, somente por nome e booleano;
// nunca imprime valor de ambiente. Fail-closed: ref obrigatoria invalida -> rc=2.

namespace App\Console\Commands;

use App\Support\G2Config;
use Illuminate\Console\Command;

final class ExpedicaoRefsG2Command extends Command
{
    protected $signature = 'expedicao:refs-g2';

    protected $description = 'Checklist (nomes/booleanos) das refs G2_* aceitas pela zona AGPL';

    public function handle(): int
    {
        $doc = G2Config::checklist();
        // $this->line usa o buffer do Artisan (capturável em teste) e mantém o JSON puro no stdout.
        $this->line(json_encode($doc, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));

        return $doc['todas_ok'] ? 0 : 2;
    }
}
