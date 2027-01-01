<?php

// Adicionado pela Expedição Nexus em 2027-01-01 (P4.2-08 — tracking público).
// Autenticação HMAC-SHA256 fail-closed das rotas internas BFF->zona
// (/int/v1/expedicao/rastreio/publico/*), conforme adendo de Segurança
// a82a07b3: header `X-Expedicao-P4208: t=<unix>,n=<nonce>,v1=<hex64>`;
// canonical METODO\n/caminho\nsha256(corpo)\ntimestamp\nnonce. Secret >= 32
// chars em EXPEDICAO_P4208_BFF_SECRET (+ _PREVIOUS para rotação), skew padrão
// 60 s. Sem secret válido => 503 fail-closed; header ausente/malformado/
// assinatura inválida/expirado/nonce repetido (anti-replay SET NX via cache
// compartilhado) => 401 uniforme sem detalhe e sem logar header/corpo/nonce/
// segredo. Cache indisponível => 503 (nunca libera).

namespace App\Support\Expedicao\P4208;

use App\Support\Expedicao\Sso\CacheCompartilhado;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

final class InternoAuth
{
    public const HEADER = 'X-Expedicao-P4208';

    private const MIN_SECRET_LENGTH = 32;

    /** @return array<int, string> */
    public static function secrets(): array
    {
        $secrets = [
            (string) config('expedicao_p4208.bff.secret', ''),
            (string) config('expedicao_p4208.bff.secret_previous', ''),
        ];

        return array_values(array_filter($secrets, static fn (string $s) => strlen($s) >= self::MIN_SECRET_LENGTH));
    }

    public static function configured(): bool
    {
        return count(self::secrets()) > 0;
    }

    public static function maxSkewSeconds(): int
    {
        return max(1, (int) config('expedicao_p4208.bff.max_skew_seconds', 60));
    }

    public static function gerarNonce(): string
    {
        return rtrim(strtr(base64_encode(random_bytes(16)), '+/', '-_'), '=');
    }

    public static function canonical(string $method, string $path, string $body, int $timestamp, string $nonce): string
    {
        return strtoupper($method)."\n"
            .$path."\n"
            .hash('sha256', $body)."\n"
            .$timestamp."\n"
            .$nonce;
    }

    public static function sign(string $secret, string $method, string $path, string $body, int $timestamp, string $nonce): string
    {
        return hash_hmac('sha256', self::canonical($method, $path, $body, $timestamp, $nonce), $secret);
    }

    public static function headerValue(string $secret, string $method, string $path, string $body, int $timestamp, ?string $nonce = null): string
    {
        $nonce ??= self::gerarNonce();

        return 't='.$timestamp.',n='.$nonce.',v1='.self::sign($secret, $method, $path, $body, $timestamp, $nonce);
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
        if ($fields === null || count($fields) !== 3 || !isset($fields['t'], $fields['n'], $fields['v1'])) {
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

        $nonce = $fields['n'];
        if (preg_match('/^[A-Za-z0-9_-]{16,128}$/', $nonce) !== 1) {
            return self::fail(401, 'Não autorizado.', 'nao_autorizado');
        }

        $signature = strtolower($fields['v1']);
        if (preg_match('/^[0-9a-f]{64}$/', $signature) !== 1) {
            return self::fail(401, 'Não autorizado.', 'nao_autorizado');
        }

        $path = '/'.ltrim($request->path(), '/');
        $canonical = self::canonical($request->method(), $path, $request->getContent(), $timestampInt, $nonce);
        $matched = null;
        foreach (self::secrets() as $secret) {
            if (hash_equals(hash_hmac('sha256', $canonical, $secret), $signature)) {
                $matched = $secret;
                break;
            }
        }
        if ($matched === null) {
            return self::fail(401, 'Não autorizado.', 'nao_autorizado');
        }

        // Anti-replay do nonce (SET NX) no cache compartilhado; sem cache
        // compartilhado -> 503 fail-closed (nunca aceita replay por falta de cache).
        try {
            CacheCompartilhado::exigirDisponivel();
            $chaveNonce = 'expedicao:p4208:nonce:'.hash_hmac('sha256', $nonce, $matched);
            if (!Cache::add($chaveNonce, 1, 2 * self::maxSkewSeconds())) {
                return self::fail(401, 'Não autorizado.', 'nao_autorizado');
            }
        } catch (\Throwable) {
            return self::fail(503, 'Rastreamento indisponível.', 'indisponivel');
        }

        return ['ok' => true, 'status' => 200, 'body' => []];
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
