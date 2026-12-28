<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// Decisão pura de escopo das habilidades do token curto SSO (nexus-sso):
// só /v1/**, leitura/escrita/despacho/publicação por escopo Nexus.

namespace App\Support\Expedicao\Sso;

final class EscopoTokenSso
{
    private const UUID_RE = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i';

    /**
     * @param array<int, mixed> $abilities
     * @return array{org:string, company:string, role:string, scopes:list<string>, jti:string}|null
     */
    public static function analisar(array $abilities): ?array
    {
        if (!in_array('nexus-sso', $abilities, true)) {
            return null;
        }
        $out = ['org' => null, 'company' => null, 'role' => null, 'jti' => null, 'scopes' => []];
        foreach ($abilities as $a) {
            if (!is_string($a)) {
                return null;
            }
            if (str_starts_with($a, 'nexus-org:')) {
                $out['org'] = substr($a, strlen('nexus-org:'));
            } elseif (str_starts_with($a, 'nexus-company:')) {
                $out['company'] = substr($a, strlen('nexus-company:'));
            } elseif (str_starts_with($a, 'nexus-role:')) {
                $out['role'] = substr($a, strlen('nexus-role:'));
            } elseif (str_starts_with($a, 'nexus-jti:')) {
                $out['jti'] = substr($a, strlen('nexus-jti:'));
            } elseif (str_starts_with($a, 'nexus-scope:')) {
                $out['scopes'][] = substr($a, strlen('nexus-scope:'));
            }
        }
        if (!is_string($out['org']) || !preg_match(self::UUID_RE, $out['org'])
            || !is_string($out['company']) || !preg_match(self::UUID_RE, $out['company'])
            || !is_string($out['jti']) || !preg_match(self::UUID_RE, $out['jti'])
            || !is_string($out['role']) || !isset(AssercaoSsoVerifier::SCOPES_POR_PAPEL[$out['role']])) {
            return null;
        }
        $scopes = array_values(array_unique($out['scopes']));
        $esperado = AssercaoSsoVerifier::SCOPES_POR_PAPEL[$out['role']];
        sort($scopes);
        sort($esperado);
        if ($scopes !== $esperado) {
            return null;
        }

        return [
            'org'     => $out['org'],
            'company' => $out['company'],
            'role'    => $out['role'],
            'scopes'  => $scopes,
            'jti'     => $out['jti'],
        ];
    }

    /**
     * @param array{org:string, company:string, role:string, scopes:list<string>, jti:string} $token
     */
    public static function permitir(array $token, string $metodo, string $caminho): bool
    {
        $metodo = strtoupper($metodo);
        $caminho = '/' . ltrim($caminho, '/');
        // Token SSO de console só alcança a API pública /v1; nunca /int/**,
        // health, source/legal, oauth, console ou socket.
        if (!str_starts_with($caminho, '/v1/')) {
            return false;
        }
        $scopes = $token['scopes'];
        if (in_array($metodo, ['GET', 'HEAD', 'OPTIONS'], true)) {
            return in_array('expedicao:read', $scopes, true);
        }
        if ($metodo === 'DELETE') {
            return in_array('expedicao:manage', $scopes, true);
        }
        if (!in_array($metodo, ['POST', 'PUT', 'PATCH'], true)) {
            return false;
        }
        if (preg_match('#/(dispatch)(/|$)#', $caminho) === 1) {
            return in_array('expedicao:dispatch', $scopes, true);
        }
        if (preg_match('#/(publish)(/|$)#', $caminho) === 1) {
            return in_array('expedicao:manage', $scopes, true);
        }

        return in_array('expedicao:write', $scopes, true);
    }
}
