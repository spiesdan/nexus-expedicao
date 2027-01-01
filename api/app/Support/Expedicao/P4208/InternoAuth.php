<?php

// Adicionado pela Expedição Nexus em 2027-01-01 (P4.2-08 — tracking público).
// Autenticação HMAC-SHA256 fail-closed das rotas internas BFF->zona
// (/int/v1/expedicao/rastreio/publico/*). Header único
// `X-Expedicao-Interno: t=<unix>,v1=<hex>`; canonical
// METODO\n/caminho\nsha256(corpo)\ntimestamp. Secret >= 32 chars em
// expedicao_p4208.interno.secret (+ _previous para rotação). Sem secret válido
// => 503 fail-closed; header ausente/malformado/expirado/assinatura inválida
// => 401 uniforme (sem detalhe e sem logar assinatura/segredo). Mesmo padrão
// do GateVerifier (C-08) e do exchange SSO (401/503 fail-closed).

namespace App\Support\Expedicao\P4208;

use Illuminate\Http\Request;

final class InternoAuth
{
    public const HEADER = 'X-Expedicao-Interno';

    private const MIN_SECRET_LENGTH = 32;

    /** @return array<int, string> */
    public static function secrets(): array
    {
        $secrets = [
            (string) config('expedicao_p4208.interno.secret', ''),
            (string) config('expedicao_p4208.interno.secret_previous', ''),
        ];

        return array_values(array_filter($secrets, static fn (string $s) => strlen($s) >= self::MIN_SECRET_LENGTH));
    }

    public static function configured(): bool
    {
        return count(self::secrets()) > 0;
    }

    public static function maxSkewSeconds(): int
    {
        return max(1, (int) config('expedicao_p4208.interno.max_skew_seconds', 300));
    }

    public static function canonical(string $method, string $path, string $body, int $timestamp): string
    {
        return strtoupper($method)."\n"
            .$path."\n"
            .hash('sha256', $body)."\n"
            .$timestamp;
    }

    public static function sign(string $secret, string $method, string $path, string $body, int $timestamp): string
    {
        return hash_hmac('sha256', self::canonical($method, $path, $body, $timestamp), $secret);
    }

    public static function headerValue(string $secret, string $method, string $path, string $body, int $timestamp): string
    {
        return 't='.$timestamp.',v1='.self::sign($secret, $method, $path, $body, $timestamp);
    }

    /** @return array<string, string>|null */
    public static function parseHeader(string $header): ?array
    {
        $fields = [];
        foreach (explode(',', $header) as $chunk) {
            $chunk = trim($chunk);
            if ($chunk === '') {
                continue;
            }
            $pos = strpos($chunk, '=');
            if ($pos === false) {
                return null;
            }
            $key = trim(substr($chunk, 0, $pos));
            $value = trim(substr($chunk, $pos + 1));
            if ($key === '' || array_key_exists($key, $fields)) {
                return null;
            }
            $fields[$key] = $value;
        }

        return $fields === [] ? null : $fields;
    }

    /**
     * @return array{ok:bool, status:int, body:array<string, mixed>}
     */
    public static function verify(Request $request): array
    {
        if (!self::configured()) {
            return self::fail(503, 'Rastreamento indisponível.', 'indisponivel');
        }

        $raw = trim((string) $request->header(self::HEADER, ''));
        if ($raw === '' || strlen($raw) > 512) {
            return self::fail(401, 'Não autorizado.', 'nao_autorizado');
        }

        $fields = self::parseHeader($raw);
        if ($fields === null || count($fields) !== 2 || !isset($fields['t'], $fields['v1'])) {
            return self::fail(401, 'Não autorizado.', 'nao_autorizado');
        }

        $timestamp = $fields['t'];
        if (preg_match('/^\d{1,12}$/', $timestamp) !== 1) {
            return self::fail(401, 'Não autorizado.', 'nao_autorizado');
        }
        $timestampInt = (int) $timestamp;
        if (abs(time() - $timestampInt) > self::maxSkewSeconds()) {
            return self::fail(401, 'Não autorizado.', 'nao_autorizado');
        }

        $signature = strtolower($fields['v1']);
        if (preg_match('/^[0-9a-f]{64}$/', $signature) !== 1) {
            return self::fail(401, 'Não autorizado.', 'nao_autorizado');
        }

        $path = '/'.ltrim($request->path(), '/');
        $canonical = self::canonical($request->method(), $path, $request->getContent(), $timestampInt);
        foreach (self::secrets() as $secret) {
            if (hash_equals(hash_hmac('sha256', $canonical, $secret), $signature)) {
                return ['ok' => true, 'status' => 200, 'body' => []];
            }
        }

        return self::fail(401, 'Não autorizado.', 'nao_autorizado');
    }

    /**
     * @return array{ok:bool, status:int, body:array<string, mixed>}
     */
    private static function fail(int $status, string $error, string $code): array
    {
        return [
            'ok' => false,
            'status' => $status,
            'body' => ['error' => $error, 'codigo' => $code],
        ];
    }
}
