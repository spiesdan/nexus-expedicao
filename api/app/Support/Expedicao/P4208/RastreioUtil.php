<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-08 — rastreio/portal).
// Utilidades puras: token forte, hash de token/PIN, cursor opaco, URL https
// limpa (mesma regra SEG-02 do P4.2-09) e ISO-8601.

namespace App\Support\Expedicao\P4208;

final class RastreioUtil
{
    // C-03: KDF lento com salt por link (PBKDF2-HMAC-SHA256, 120k iterações).
    private const PIN_ITERACOES = 120000;
    private const PIN_ITERACOES_MAX = 2000000;

    public static function base64url(string $binario): string
    {
        return rtrim(strtr(base64_encode($binario), '+/', '-_'), '=');
    }

    public static function tokenForte(): string
    {
        return self::base64url(random_bytes(32));
    }

    public static function hashToken(string $token): string
    {
        return hash('sha256', $token);
    }

    public static function codificarPin(string $pin): string
    {
        $salt = bin2hex(random_bytes(16));
        $hash = hash_pbkdf2('sha256', $pin, $salt, self::PIN_ITERACOES, 64);

        return 'pbkdf2$'.self::PIN_ITERACOES.'$'.$salt.'$'.$hash;
    }

    public static function verificarPin(string $pin, ?string $pinHash): bool
    {
        if (!is_string($pinHash) || $pinHash === '') {
            return false;
        }
        $partes = explode('$', $pinHash);
        if (count($partes) !== 4 || $partes[0] !== 'pbkdf2' || !ctype_digit($partes[1]) || $partes[2] === '') {
            return false;
        }
        $iteracoes = (int) $partes[1];
        if ($iteracoes < 1 || $iteracoes > self::PIN_ITERACOES_MAX) {
            return false;
        }
        $calculado = hash_pbkdf2('sha256', $pin, $partes[2], $iteracoes, 64);

        return hash_equals($partes[3], $calculado);
    }

    /**
     * URL https limpa: sem userinfo, sem query/fragmento (origem pública).
     */
    public static function origemPublicaValida(string $url): bool
    {
        if ($url === '' || strlen($url) > 300) {
            return false;
        }
        $partes = parse_url($url);
        if (!is_array($partes)) {
            return false;
        }
        $esquema = strtolower((string) ($partes['scheme'] ?? ''));
        if (!filter_var($url, FILTER_VALIDATE_URL) || $esquema !== 'https' || empty($partes['host'])) {
            return false;
        }
        if (array_key_exists('user', $partes) || array_key_exists('pass', $partes) || array_key_exists('query', $partes) || array_key_exists('fragment', $partes)) {
            return false;
        }

        return true;
    }

    /**
     * C-05: logo same-origin (relativo ou https da origem pública) ou host em
     * allowlist explícita; https sem userinfo/query/fragmento. Imagem de
     * terceiro arbitrário vaza IP/Referer do titular (subprocessador L8).
     *
     * @param array<int, string> $hostsPermitidos
     */
    public static function logoUrlPermitida(string $url, string $origemPublica, array $hostsPermitidos = []): bool
    {
        $url = trim($url);
        if ($url === '' || strlen($url) > 500 || preg_match('/[\x00-\x20\x7f]/', $url) === 1) {
            return false;
        }
        // Relativa same-origin: /caminho (nunca //host ou ..).
        if (str_starts_with($url, '/')) {
            if (str_starts_with($url, '//') || str_contains($url, '\\') || str_contains($url, '..')) {
                return false;
            }

            return preg_match('#^/[A-Za-z0-9._~\-/]*$#', $url) === 1;
        }
        $partes = parse_url($url);
        if (!is_array($partes)) {
            return false;
        }
        $esquema = strtolower((string) ($partes['scheme'] ?? ''));
        $host = strtolower((string) ($partes['host'] ?? ''));
        if (!filter_var($url, FILTER_VALIDATE_URL) || $esquema !== 'https' || $host === '') {
            return false;
        }
        if (array_key_exists('user', $partes) || array_key_exists('pass', $partes) || array_key_exists('query', $partes) || array_key_exists('fragment', $partes)) {
            return false;
        }
        $porta = (int) ($partes['port'] ?? 443);
        if ($porta !== 443) {
            return false;
        }
        $origem = parse_url($origemPublica);
        if (is_array($origem)) {
            $hostOrigem = strtolower((string) ($origem['host'] ?? ''));
            $portaOrigem = (int) ($origem['port'] ?? 443);
            if ($hostOrigem !== '' && $host === $hostOrigem && $porta === $portaOrigem) {
                return true;
            }
        }
        $allow = array_map(static fn ($h) => strtolower(trim((string) $h)), $hostsPermitidos);

        return in_array($host, $allow, true);
    }

    /**
     * C-05: texto legal literal, sem HTML/markup, tamanho limitado.
     */
    public static function textoLiteral(string $texto, int $max = 300): string
    {
        $limpo = preg_replace('#<(script|style)\b[^>]*>.*?</\1>#is', '', $texto) ?? '';
        $limpo = strip_tags($limpo);
        $limpo = str_replace(['<', '>', '`'], '', $limpo);
        $limpo = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/', '', $limpo) ?? '';
        $limpo = preg_replace('/\s+/u', ' ', $limpo) ?? '';
        $limpo = trim($limpo);
        if ($max > 0 && mb_strlen($limpo) > $max) {
            $limpo = mb_substr($limpo, 0, $max);
        }

        return $limpo;
    }

    /** @param array<string, mixed> $dados */
    public static function cursorCodificar(array $dados): string
    {
        return self::base64url(json_encode($dados, JSON_THROW_ON_ERROR));
    }

    /**
     * @return array<string, mixed>|null null quando malformado
     */
    public static function cursorDecodificar(mixed $cursor): ?array
    {
        if (!is_string($cursor) || $cursor === '' || strlen($cursor) > 300 || preg_match('/^[A-Za-z0-9_-]+$/', $cursor) !== 1) {
            return null;
        }
        $json = base64_decode(strtr($cursor, '-_', '+/'), true);
        if (!is_string($json)) {
            return null;
        }
        try {
            $dados = json_decode($json, true, 8, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            return null;
        }

        return is_array($dados) ? $dados : null;
    }

    public static function iso(mixed $valor): ?string
    {
        if ($valor === null || $valor === '') {
            return null;
        }
        try {
            if ($valor instanceof \DateTimeInterface) {
                return \Illuminate\Support\Carbon::instance($valor)->toIso8601String();
            }

            return \Illuminate\Support\Carbon::parse((string) $valor)->toIso8601String();
        } catch (\Throwable) {
            return null;
        }
    }
}
