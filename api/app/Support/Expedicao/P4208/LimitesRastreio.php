<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-08 — rastreio/portal).
// Rate limit em cache compartilhado (fail-closed 503). C-04: chaves de bucket
// por HMAC-SHA256 com segredo do servidor (nunca sha256 puro de número/IP
// previsível e nunca token/PIN/IP em claro). Sem segredo => 503 fail-closed.

namespace App\Support\Expedicao\P4208;

use App\Support\Expedicao\Sso\CacheCompartilhado;

final class LimitesRastreio
{
    public static function publico(array $categorias): void
    {
        $rate = (array) config('expedicao_p4208.rate.publico', []);
        $janela = max(1, (int) ($rate['window'] ?? 60));
        $mapa = [
            'global' => (int) ($rate['global'] ?? 5000),
        ];
        foreach ($categorias as $tipo => $valor) {
            if (!in_array($tipo, ['token', 'numero', 'ip'], true)) {
                continue;
            }
            if (!is_string($valor) || $valor === '') {
                continue;
            }
            $mapa[$tipo.':'.self::chave($tipo, $valor)] = (int) ($rate[$tipo] ?? 0);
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
        self::consumir('publico:pin:'.self::chave('pin', $linkUuid), $min, $janela);
    }

    public static function console(string $tipo, string $company, ?string $credencial): void
    {
        $rate = (array) config('expedicao_p4208.rate.console', []);
        $janela = max(1, (int) ($rate['window'] ?? 60));
        $credHash = self::chave('console:cred', $credencial ?? 'sem-credencial');
        $orgHash = self::chave('console:org', $company);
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

    /**
     * C-04: identificador opaco de bucket (HMAC-SHA256 truncado em 32 hex).
     */
    public static function chave(string $tipo, string $valor): string
    {
        return substr(hash_hmac('sha256', $tipo.':'.$valor, self::segredo($tipo === 'ip' ? 'ip' : 'rate')), 0, 32);
    }

    private static function segredo(string $escopo): string
    {
        if ($escopo === 'ip') {
            // Adendo §2: bucket de IP usa segredo dedicado de ip_hmac (sem
            // fallback para o segredo do rate); ausente => 503 fail-closed.
            $candidatosIp = [
                (string) config('expedicao_p4208.ip_hmac.secret', ''),
                (string) config('expedicao_p4208.ip_hmac.secret_previous', ''),
            ];
            foreach ($candidatosIp as $s) {
                if (strlen($s) >= 32) {
                    return $s;
                }
            }
            throw new RastreioErro('Rastreamento indisponível.', 503, 'indisponivel');
        }
        $candidatos = [
            (string) config('expedicao_p4208.rate.secret', ''),
            (string) config('expedicao_p4208.bff.secret', ''),
        ];
        foreach ($candidatos as $s) {
            if (strlen($s) >= 32) {
                return $s;
            }
        }
        $appKey = (string) config('app.key', '');
        if (strlen($appKey) >= 32) {
            return $appKey;
        }
        throw new RastreioErro('Rastreamento indisponível.', 503, 'indisponivel');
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
