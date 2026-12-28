<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// Anti-replay e rate limit do exchange/tracker só valem com cache
// compartilhado (Redis/Valkey no staging). Sem cache compartilhado a rota
// falha fechado (503) em vez de cair em memória do processo.

namespace App\Support\Expedicao\Sso;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\RateLimiter;

final class CacheCompartilhado
{
    public static function driver(): string
    {
        $store = (string) config('cache.default', '');
        if ($store === '') {
            return '';
        }

        return (string) config("cache.stores.{$store}.driver", '');
    }

    public static function disponivel(): bool
    {
        $driver = self::driver();
        if (in_array($driver, ['redis', 'memcached', 'database', 'dynamodb'], true)) {
            return true;
        }
        // array só é aceito em testes (phpunit.xml); fora disso não é
        // compartilhado entre workers e permitiria replay/limite por processo.
        if ($driver === 'array' && (app()->runningUnitTests() || config('app.env') === 'testing')) {
            return true;
        }

        return false;
    }

    public static function exigirDisponivel(): void
    {
        if (!self::disponivel()) {
            throw new SsoIndisponivelException('Cache compartilhado indisponível para SSO/tracker.');
        }
    }

    /**
     * Consome uma tentativa do balde. Retorna null quando permitido ou os
     * segundos de espera (Retry-After) quando excedeu o limite.
     */
    public static function permitir(string $chave, int $maximo, int $janelaSegundos): ?int
    {
        self::exigirDisponivel();
        $maximo = max(1, $maximo);
        $janela = max(1, $janelaSegundos);
        $fullKey = 'expedicao:limite:' . $chave;
        try {
            if (RateLimiter::tooManyAttempts($fullKey, $maximo)) {
                return max(1, RateLimiter::availableIn($fullKey));
            }
            RateLimiter::hit($fullKey, $janela);
        } catch (\Throwable) {
            throw new SsoIndisponivelException('Rate limit indisponível.');
        }

        return null;
    }

    /**
     * Anti-replay one-time atômico do jti (Cache::add => SET NX no Redis).
     * Retorna false se o jti já foi consumido.
     */
    public static function consumirJti(string $jti, int $ttlSegundos): bool
    {
        self::exigirDisponivel();
        $chave = 'expedicao:sso:jti:' . $jti;
        try {
            return (bool) Cache::add($chave, 1, max(1, $ttlSegundos));
        } catch (\Throwable) {
            throw new SsoIndisponivelException('Anti-replay indisponível.');
        }
    }

    public static function hashCurto(string $valor, int $tamanho = 24): string
    {
        return substr(hash('sha256', $valor), 0, max(8, min(64, $tamanho)));
    }
}
