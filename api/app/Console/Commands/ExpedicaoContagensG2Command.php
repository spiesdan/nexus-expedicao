<?php

// Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
// P5/G2: fonte viva de contagens/checksums por company (A/B/SUSPENSA) da zona.
// Roda somente em staging sintetico declarado e com G2_CONTAGENS_FIXTURES
// valido; imprime apenas JSON (sem PII/segredo) para o runner via
// G2_CONTAGENS_CMD (scripts/staging/g2-contagens.sh).

namespace App\Console\Commands;

use App\Support\G2Contagens;
use App\Support\LegalIdentity;
use Illuminate\Console\Command;

final class ExpedicaoContagensG2Command extends Command
{
    protected $signature = 'expedicao:contagens-g2';

    protected $description = 'Fonte viva G2 (JSON) com contagens/checksums por company A/B/SUSPENSA (somente staging sintetico)';

    public function handle(G2Contagens $contagens): int
    {
        if (!LegalIdentity::syntheticStaging()) {
            fwrite(STDERR, "RECUSADO: expedicao:contagens-g2 so roda com EXPEDICAO_SYNTHETIC_STAGING=true (staging sintetico).\n");

            return 2;
        }

        try {
            $doc = $contagens->snapshot();
        } catch (\Throwable $e) {
            // Mensagem interna sem valor de segredo/PII; o runner recebe rc!=0 e nao inventa PASS.
            fwrite(STDERR, 'FALHOU: '.$e->getMessage()."\n");

            return 2;
        }

        // $this->line usa o buffer do Artisan (capturável em teste) e mantém o JSON puro no stdout.
        $this->line(json_encode($doc, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));

        return 0;
    }
}
