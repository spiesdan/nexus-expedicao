<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-08 — rastreio/portal).
// Rate limit em cache compartilhado (fail-closed 503). Chaves sempre com hash
// de credencial/IP; nunca token/PIN/IP em claro.

namespace App\Support\Expedicao\P4208;

use App\Support\Expedicao\Sso\CacheCompartilhado;

final class LimitesRastreio
{
    public static function publico(array $categorias): void
    {
        $rate = (array) config('expedicao_p4208.rate.publico', []);
        $janela = max(1, (int) ($rate['window'] ?? 60));
        $mapa = [
            'global' => (int) ($rate['global'] ?? 3000),
        ];
        foreach ($categorias as $tipo => $valor) {
            if (!in_array($tipo, ['token', 'numero', 'ip'], true)) {
                continue;
            }
            if (!is_string($valor) || $valor === '') {
                continue;
            }
            $mapa[$tipo.':'.CacheCompartilhado::hashCurto($valor, 32)] = (int) ($rate[$tipo] ?? 0);
        }
        foreach ($mapa as $chave => $maximo) {
            if ($maximo <= 0) {
                continue;
            }
            self::consumir('publico:'.$chave, $maximo, $janela);
        }
    }

    public static function pinTentativa(string $linkUuid): void
    {
        $min = max(1, (int) config('expedicao_p4208.link.pin_tentativas_max', 10));
        $janela = max(1, (int) config('expedicao_p4208.link.pin_tentativas_janela_s', 900));
        self::consumir('publico:pin:'.CacheCompartilhado::hashCurto($linkUuid, 32), $min, $janela);
    }

    public static function console(string $tipo, string $company, ?string $credencial): void
    {
        $rate = (array) config('expedicao_p4208.rate.console', []);
        $janela = max(1, (int) ($rate['window'] ?? 60));
        $credHash = CacheCompartilhado::hashCurto($credencial ?? 'sem-credencial', 32);
        $orgHash = CacheCompartilhado::hashCurto($company, 32);
        $baldes = match ($tipo) {
            'leitura'   => [
                ['console:leitura:cred:'.$credHash, (int) ($rate['leitura_por_chave'] ?? 240), $janela],
                ['console:leitura:org:'.$orgHash, (int) ($rate['leitura_por_org'] ?? 600), $janela],
            ],
            'criacao'   => [
                ['console:criacao:cred:'.$credHash, (int) ($rate['criacao_por_chave'] ?? 10), $janela],
                ['console:criacao:org:'.$orgHash, (int) ($rate['criacao_por_org_h'] ?? 30), 3600],
            ],
            'revogacao' => [
                ['console:revogacao:cred:'.$credHash, (int) ($rate['revogacao_por_chave'] ?? 60), $janela],
            ],
            default     => [],
        };
        foreach ($baldes as [$chave, $maximo, $jan]) {
            if ($maximo > 0) {
                self::consumir($chave, $maximo, $jan);
            }
        }
    }

    public static function consumir(string $chave, int $maximo, int $janelaSegundos): void
    {
        try {
            $espera = CacheCompartilhado::permitir($chave, $maximo, $janelaSegundos);
        } catch (\Throwable) {
            throw new RastreioErro('Rastreamento indisponível.', 503, 'indisponivel');
        }
        if ($espera !== null) {
            throw new RastreioErro('Muitas requisições.', 429, 'muitas_requisicoes', [], max(1, $espera));
        }
    }
}
