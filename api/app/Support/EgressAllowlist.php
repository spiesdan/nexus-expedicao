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

    /**
     * Valida o destino completo: host/IP literal na allowlist (com sufixos
     * negados) e, para nomes DNS, cada IP resolvido. Nome interno (sem ponto)
     * precisa resolver para loopback/RFC1918/ULA; qualquer destino link-local
     * (metadata 169.254.169.254), multicast ou indefinido e recusado. Usado no
     * cliente Guzzle do CallWebhookJob (C-05/C-09), que nao passa pelo
     * middleware global do cliente HTTP do Laravel.
     */
    public static function destinationAllowed(string $url): bool
    {
        if (!self::urlAllowed($url)) {
            return false;
        }

        $host = parse_url($url, PHP_URL_HOST);
        if (!is_string($host)) {
            return false;
        }
        $host = self::normalizeHost($host);
        if ($host === '') {
            return false;
        }

        if (filter_var($host, FILTER_VALIDATE_IP) !== false) {
            return !self::ipForbidden($host);
        }

        $ips = self::resolveHost($host);
        if ($ips === []) {
            return false;
        }

        $internalName = !str_contains($host, '.');
        foreach ($ips as $ip) {
            if (self::ipForbidden($ip)) {
                return false;
            }
            if ($internalName && !self::ipPrivateOrLoopback($ip)) {
                return false;
            }
        }

        return true;
    }

    /**
     * @return array<int, string>
     */
    public static function resolveHost(string $host): array
    {
        $host = self::normalizeHost($host);
        if ($host === '') {
            return [];
        }
        if (filter_var($host, FILTER_VALIDATE_IP) !== false) {
            return [$host];
        }

        $ips = [];
        if (function_exists('dns_get_record')) {
            $records = @dns_get_record($host, DNS_A | DNS_AAAA);
            foreach ((array) $records as $record) {
                if (!empty($record['ip']) && is_string($record['ip'])) {
                    $ips[] = $record['ip'];
                }
                if (!empty($record['ipv6']) && is_string($record['ipv6'])) {
                    $ips[] = $record['ipv6'];
                }
            }
        }
        $v4 = @gethostbynamel($host);
        if (is_array($v4)) {
            $ips = array_merge($ips, $v4);
        }

        $valid = [];
        foreach ($ips as $ip) {
            if (filter_var($ip, FILTER_VALIDATE_IP) !== false) {
                $valid[] = $ip;
            }
        }

        return array_values(array_unique($valid));
    }

    public static function ipForbidden(string $ip): bool
    {
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) !== false) {
            $long = ip2long($ip);
            if ($long === false) {
                return true;
            }

            return ($long >= ip2long('0.0.0.0') && $long <= ip2long('0.255.255.255'))
                || ($long >= ip2long('169.254.0.0') && $long <= ip2long('169.254.255.255'))
                || ($long >= ip2long('224.0.0.0') && $long <= ip2long('239.255.255.255'))
                || ($long >= ip2long('240.0.0.0'));
        }

        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) !== false) {
            $packed = @inet_pton($ip);
            if (!is_string($packed) || strlen($packed) !== 16) {
                return true;
            }
            $first = ord($packed[0]);
            $second = ord($packed[1]);
            if ($packed === str_repeat("\0", 16)) {
                return true;
            }
            // fe80::/10 (link-local) e ff00::/8 (multicast).
            if ($first === 0xfe && ($second & 0xc0) === 0x80) {
                return true;
            }
            if ($first === 0xff) {
                return true;
            }
            // IPv4 mapeado ::ffff:a.b.c.d
            if (substr($packed, 0, 10) === str_repeat("\0", 10) && substr($packed, 10, 2) === "\xff\xff") {
                $v4 = inet_ntop(substr($packed, 12, 4));

                return !is_string($v4) || self::ipForbidden($v4);
            }

            return false;
        }

        return true;
    }

    public static function ipPrivateOrLoopback(string $ip): bool
    {
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) !== false) {
            $long = ip2long($ip);
            if ($long === false) {
                return false;
            }

            return ($long >= ip2long('10.0.0.0') && $long <= ip2long('10.255.255.255'))
                || ($long >= ip2long('172.16.0.0') && $long <= ip2long('172.31.255.255'))
                || ($long >= ip2long('192.168.0.0') && $long <= ip2long('192.168.255.255'))
                || ($long >= ip2long('127.0.0.0') && $long <= ip2long('127.255.255.255'));
        }

        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) !== false) {
            $packed = @inet_pton($ip);
            if (!is_string($packed) || strlen($packed) !== 16) {
                return false;
            }
            if ($packed === str_repeat("\0", 15)."\x01") {
                return true;
            }
            // fc00::/7 (ULA).
            return (ord($packed[0]) & 0xfe) === 0xfc;
        }

        return false;
    }
}
