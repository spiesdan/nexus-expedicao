<?php

// C-04/C-05: segredos >= 32 chars com separação de domínio. O mesmo segredo
// nunca é usado cru para dois propósitos; variável presente porém curta ou
// fora do formato -> 503 fail-closed; ausência total -> 503 (zona) / unsigned
// permitido só ao BFF quando a variável está AUSENTE (módulo do BFF).

namespace App\Support\Expedicao\P4204;

final class Segredos
{
    public const DOM_HMAC = 'expedicao:p4204:hmac:v1:';
    public const DOM_RATE = 'expedicao:p4204:rate:v1:';
    public const MIN = 32;

    /** @return array<int, string> segredos crus configurados (não vazios) */
    private static function crusHmac(): array
    {
        $out = [];
        foreach ([(string) config('expedicao_p4204.bff.secret', ''), (string) config('expedicao_p4204.bff.secret_previous', '')] as $s) {
            if ($s !== '') {
                $out[] = $s;
            }
        }

        return $out;
    }

    /**
     * Chaves derivadas para HMAC interno: [chave_atual, chave_anterior?].
     * Qualquer valor presente < 32 ou ausente -> 503 fail-closed.
     *
     * @return array<int, string>
     */
    public static function chavesHmac(): array
    {
        $crus = array_values(array_filter([
            (string) config('expedicao_p4204.bff.secret', ''),
            (string) config('expedicao_p4204.bff.secret_previous', ''),
        ], static fn (string $s) => $s !== ''));
        if ($crus === []) {
            throw new Erro(503, 'indisponivel');
        }
        $chaves = [];
        foreach ($crus as $s) {
            if (!self::valido($s)) {
                throw new Erro(503, 'indisponivel');
            }
            $chaves[] = hash_hmac('sha256', self::DOM_HMAC, $s, true);
        }

        return $chaves;
    }

    public static function hmacConfigurado(): bool
    {
        try {
            self::chavesHmac();

            return true;
        } catch (Erro) {
            return false;
        }
    }

    /**
     * Chave derivada de rate: EXPEDICAO_P4204_RATE_SECRET (>=32). Fallback só
     * se a variável de rate estiver AUSENTE: BFF_SECRET/_PREVIOUS (>=32),
     * sempre com o prefixo de domínio. Nunca app.key.
     */
    public static function chaveRate(): string
    {
        $rate = (string) config('expedicao_p4204.rate.secret', '');
        if ($rate !== '') {
            if (!self::valido($rate)) {
                throw new Erro(503, 'indisponivel');
            }

            return hash_hmac('sha256', self::DOM_RATE, $rate, true);
        }
        foreach ([(string) config('expedicao_p4204.bff.secret', ''), (string) config('expedicao_p4204.bff.secret_previous', '')] as $s) {
            if ($s === '') {
                continue;
            }
            if (!self::valido($s)) {
                throw new Erro(503, 'indisponivel');
            }

            return hash_hmac('sha256', self::DOM_RATE, $s, true);
        }
        throw new Erro(503, 'indisponivel');
    }

    public static function valido(string $s): bool
    {
        return strlen($s) >= self::MIN && strlen($s) <= 4096 && preg_match('/^[\x21-\x7e]+$/', $s) === 1;
    }
}
