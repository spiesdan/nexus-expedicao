<?php

// C-13: rate limit na zona por HMAC-SHA256 de chave/org com segredo de rate
// derivado (nunca UUID/credencial/API key crus); janela 60 s; leitura
// 240/min chave e 600/min org; escrita 60/min chave e 120/min org; estouro ->
// 429 muitas_requisicoes + Retry-After >= 1; store indisponível -> 503.

namespace App\Support\Expedicao\P4204;

use App\Support\Expedicao\Sso\CacheCompartilhado;

final class Limites
{
    public static function console(bool $escrita, string $company, ?string $credencial): void
    {
        $rate = (array) config('expedicao_p4204.rate', []);
        $janela = max(1, (int) ($rate['window'] ?? 60));
        $chaveRate = Segredos::chaveRate();
        $hChave = substr(hash_hmac('sha256', 'chave:'.($credencial ?? 'sem-credencial'), $chaveRate), 0, 32);
        $hOrg = substr(hash_hmac('sha256', 'org:'.$company, $chaveRate), 0, 32);
        $prefixo = $escrita ? 'exp:p4204:console:w:' : 'exp:p4204:console:r:';
        $baldes = $escrita
            ? [[$prefixo.$hChave, (int) ($rate['escrita_por_chave'] ?? 60)], [$prefixo.'org:'.$hOrg, (int) ($rate['escrita_por_org'] ?? 120)]]
            : [[$prefixo.$hChave, (int) ($rate['leitura_por_chave'] ?? 240)], [$prefixo.'org:'.$hOrg, (int) ($rate['leitura_por_org'] ?? 600)]];
        foreach ($baldes as [$chave, $max]) {
            if ($max <= 0) {
                continue;
            }
            try {
                $espera = CacheCompartilhado::permitir($chave, $max, $janela);
            } catch (\Throwable) {
                throw new Erro(503, 'indisponivel');
            }
            if ($espera !== null) {
                throw new Erro(429, 'muitas_requisicoes', null, [], max(1, $espera));
            }
        }
    }
}
