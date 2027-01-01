<?php

// C-03/C-04/C-06: HMAC obrigatório em toda chamada de console, canonical
// exato sobre o request-target cru (path + query exatamente como transmitida),
// ator assinado `usuario:<uuid>` minúsculo, nonce base64url novo por requisição
// com anti-replay SET NX (TTL >= 2x skew e >= 120 s; default 180 s), _PREVIOUS
// só para verificação, segredo >= 32 com separação de domínio.

namespace App\Support\Expedicao\P4204;

use App\Support\Expedicao\Sso\CacheCompartilhado;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

final class AutenticacaoInterna
{
    public const HEADER = 'X-Expedicao-P4204';
    public const HEADER_ATOR = 'X-Expedicao-P4204-Ator';
    public const ATOR_RE = '/^usuario:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/';

    public static function canonical(string $metodo, string $target, string $corpo, int $t, string $n, string $atorToken): string
    {
        return strtoupper($metodo)."\n"
            .$target."\n"
            .hash('sha256', $corpo)."\n"
            .$t."\n"
            .$n."\n"
            .$atorToken;
    }

    /** @return string target cru: path + (?query) como transmitido */
    public static function requestTarget(Request $request): string
    {
        $uri = (string) $request->getRequestUri();
        if ($uri !== '' && $uri[0] === '/') {
            $pos = strpos($uri, '#');
            $uri = $pos === false ? $uri : substr($uri, 0, $pos);
            $q = strpos($uri, '?');
            if ($q === false) {
                return $uri;
            }
            $qs = (string) ($request->server('QUERY_STRING') ?? '');
            if ($qs !== '') {
                return substr($uri, 0, $q).'?'.$qs;
            }
            // Requisição de teste pode não preencher QUERY_STRING.
            return $uri;
        }
        $path = '/'.ltrim($request->path(), '/');
        $qs = (string) ($request->server('QUERY_STRING') ?? '');

        return $qs === '' ? $path : $path.'?'.$qs;
    }

    public static function sign(string $chaveDerivada, string $metodo, string $target, string $corpo, int $t, string $n, string $atorToken): string
    {
        return hash_hmac('sha256', self::canonical($metodo, $target, $corpo, $t, $n, $atorToken), $chaveDerivada);
    }

    public static function headerValue(string $segredo, string $metodo, string $target, string $corpo, int $t, string $atorToken, ?string $nonce = null): string
    {
        $nonce ??= rtrim(strtr(base64_encode(random_bytes(16)), '+/', '-_'), '=');
        $chave = hash_hmac('sha256', Segredos::DOM_HMAC, $segredo, true);

        return 't='.$t.',n='.$nonce.',v1='.self::sign($chave, $metodo, $target, $corpo, $t, $nonce, $atorToken);
    }

    /** @return array{t: int, n: string, v1: string}|null */
    public static function parseHeader(string $raw): ?array
    {
        if ($raw === '' || strlen($raw) > 512) {
            return null;
        }
        $campos = [];
        foreach (explode(',', $raw) as $parte) {
            $parte = trim($parte);
            if ($parte === '') {
                continue;
            }
            $pos = strpos($parte, '=');
            if ($pos === false) {
                return null;
            }
            $k = trim(substr($parte, 0, $pos));
            $v = trim(substr($parte, $pos + 1));
            if ($k === '' || array_key_exists($k, $campos)) {
                return null;
            }
            $campos[$k] = $v;
        }
        if (count($campos) !== 3 || !isset($campos['t'], $campos['n'], $campos['v1'])) {
            return null;
        }
        if (preg_match('/^\d{1,12}$/', $campos['t']) !== 1) {
            return null;
        }
        if (preg_match('/^[A-Za-z0-9_-]{16,128}$/', $campos['n']) !== 1) {
            return null;
        }
        if (preg_match('/^[0-9a-f]{64}$/', $campos['v1']) !== 1) {
            return null;
        }

        return ['t' => (int) $campos['t'], 'n' => $campos['n'], 'v1' => $campos['v1']];
    }

    /**
     * Verifica HMAC + ator + nonce. Lança Erro 503 (sem segredo/cache) ou 401
     * uniforme (qualquer falha de credencial). Retorna o ator canônico.
     *
     * @return array{tipo: string, uuid: string}
     */
    public static function verificar(Request $request): array
    {
        $chaves = Segredos::chavesHmac(); // sem chave válida -> Erro 503
        $raw = trim((string) $request->header(self::HEADER, ''));
        $campos = self::parseHeader($raw);
        $atorToken = (string) $request->header(self::HEADER_ATOR, '');
        if ($campos === null || preg_match(self::ATOR_RE, $atorToken) !== 1) {
            throw new Erro(401, 'nao_autorizado');
        }
        $skew = max(1, (int) config('expedicao_p4204.bff.max_skew_seconds', 60));
        if (abs(time() - $campos['t']) > $skew) {
            throw new Erro(401, 'nao_autorizado');
        }
        $target = self::requestTarget($request);
        $corpo = (string) $request->getContent();
        $canonical = self::canonical($request->method(), $target, $corpo, $campos['t'], $campos['n'], $atorToken);
        $ok = false;
        $chaveUsada = null;
        foreach ($chaves as $chave) {
            if (hash_equals(hash_hmac('sha256', $canonical, $chave), $campos['v1'])) {
                $ok = true;
                $chaveUsada = $chave;
                break;
            }
        }
        if (!$ok || $chaveUsada === null) {
            throw new Erro(401, 'nao_autorizado');
        }
        $ttl = max(120, (int) config('expedicao_p4204.bff.nonce_ttl_s', 180), 2 * $skew);
        try {
            CacheCompartilhado::exigirDisponivel();
            $chaveNonce = 'expedicao:p4204:nonce:'.hash_hmac('sha256', $campos['n'], $chaveUsada);
            if (!Cache::add($chaveNonce, 1, $ttl)) {
                throw new Erro(401, 'nao_autorizado');
            }
        } catch (Erro $e) {
            throw $e;
        } catch (\Throwable) {
            throw new Erro(503, 'indisponivel');
        }

        return ['tipo' => 'usuario', 'uuid' => substr($atorToken, strlen('usuario:'))];
    }
}
