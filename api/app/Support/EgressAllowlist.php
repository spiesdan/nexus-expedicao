<?php

// Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
// C-09: allowlist de egress default-deny para chamadas HTTP de saída.

namespace App\Support;

use RuntimeException;

final class EgressAllowlist
{
    public static function enabled(): bool
    {
        return (bool) config('expedicao.egress.enabled', true);
    }

    /**
     * @return array<int, string>
     */
    public static function allowlist(): array
    {
        return array_values((array) config('expedicao.egress.allowlist', []));
    }

    /**
     * @return array<int, string>
     */
    public static function denySuffixes(): array
    {
        return array_values((array) config('expedicao.egress.deny_suffixes', ['fleetbase.io', 'fleetbase.com']));
    }

    public static function normalizeHost(string $host): string
    {
        $host = strtolower(trim($host));
        $host = trim($host, '[]');

        return rtrim($host, '.');
    }

    public static function hostAllowed(string $host): bool
    {
        $host = self::normalizeHost($host);
        if ($host === '') {
            return false;
        }

        foreach (self::denySuffixes() as $suffix) {
            $suffix = self::normalizeHost((string) $suffix);
            $suffix = ltrim($suffix, '.');
            if ($suffix !== '' && ($host === $suffix || str_ends_with($host, '.'.$suffix))) {
                return false;
            }
        }

        foreach (self::allowlist() as $entry) {
            $entry = self::normalizeHost((string) $entry);
            if ($entry === '') {
                continue;
            }
            // Aceita "host", "host:porta", "https://host/..." e ".dominio".
            $entry = (string) preg_replace('#^[a-z][a-z0-9+.-]*://#', '', $entry);
            $entry = explode('/', $entry)[0];
            if (str_starts_with($entry, '[')) {
                $entry = explode(']', $entry)[0].']';
            } elseif (substr_count($entry, ':') === 1) {
                $entry = explode(':', $entry)[0];
            }
            $entry = self::normalizeHost($entry);
            if (str_starts_with($entry, '*.')) {
                $entry = '.'.substr($entry, 2);
            }
            if ($entry === '') {
                continue;
            }
            if (str_starts_with($entry, '.')) {
                if (str_ends_with($host, $entry)) {
                    return true;
                }
            } elseif ($host === $entry) {
                return true;
            }
        }

        return false;
    }

    public static function urlAllowed(string $url): bool
    {
        $host = parse_url($url, PHP_URL_HOST);

        return is_string($host) && self::hostAllowed($host);
    }

    public static function assertUrlAllowed(string $url): void
    {
        if (!self::urlAllowed($url)) {
            $host = (string) (parse_url($url, PHP_URL_HOST) ?: $url);
            throw new RuntimeException("Egress bloqueado pela allowlist (C-09): host '{$host}' não permitido.");
        }
    }
}
