<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-08 — rastreio/portal).
// Utilidades puras: token forte, hash de token/PIN, cursor opaco, URL https
// limpa (mesma regra SEG-02 do P4.2-09) e ISO-8601.

namespace App\Support\Expedicao\P4208;

final class RastreioUtil
{
    private const PADRAO_QUERY_SECRETA = '/(secret|segredo|senha|password|passwd|token|api[_-]?key|apikey|credencial|credential|private[_-]?key|signature|(^|[^a-z0-9])(key|auth|authorization|sig)([^a-z0-9]|$))/i';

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
        $hash = hash_pbkdf2('sha256', $pin, $salt, 10000, 64);

        return 'pbkdf2$10000$'.$salt.'$'.$hash;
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
        $calculado = hash_pbkdf2('sha256', $pin, $partes[2], (int) $partes[1], 64);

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
     * URL https limpa para logo (permite path, recusa userinfo e query secreta).
     */
    public static function urlLogoValida(string $url): bool
    {
        if ($url === '' || strlen($url) > 500) {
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
        if (array_key_exists('user', $partes) || array_key_exists('pass', $partes)) {
            return false;
        }
        $query = [];
        parse_str((string) ($partes['query'] ?? ''), $query);
        foreach ($query as $chave => $valor) {
            if (is_string($chave) && preg_match(self::PADRAO_QUERY_SECRETA, $chave) === 1) {
                return false;
            }
        }

        return true;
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
