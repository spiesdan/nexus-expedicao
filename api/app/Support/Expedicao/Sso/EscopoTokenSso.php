<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// Decisão pura de escopo das habilidades do token curto SSO (nexus-sso):
// allowlist explícita e ancorada de MÉTODO + rota por escopo Nexus (SEG-ZONA-02).
// Só o que o BFF de console chama em /v1/orders*; todo o resto do /v1 público
// (drivers, contacts, customers, vehicles, places, issues, fuel-reports,
// devices, sensors, chat-channels, work-orders, tracker, etc.), /int/**,
// health, source/legal, oauth e socket são negados (403).

namespace App\Support\Expedicao\Sso;

final class EscopoTokenSso
{
    private const UUID_RE = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i';
    private const ID_RE = '[A-Za-z0-9._-]+';

    /**
     * Allowlist fechada (método + padrão ancorado + escopo Nexus exigido).
     * Espelha exatamente as chamadas do BFF de console à zona:
     * console-zona.ts (GET/POST /v1/orders, PUT|PATCH|DELETE /v1/orders/{id}) e
     * pedidos.ts (GET /v1/orders/{id}, POST /v1/orders/{id}/publish).
     *
     * @var list<array{0:string, 1:string, 2:string}>
     */
    private const REGRAS = [
        ['GET',    '#^/v1/orders$#',                        'expedicao:read'],
        ['GET',    '#^/v1/orders/'.self::ID_RE.'$#',        'expedicao:read'],
        ['POST',   '#^/v1/orders$#',                        'expedicao:write'],
        ['PUT',    '#^/v1/orders/'.self::ID_RE.'$#',        'expedicao:write'],
        ['PATCH',  '#^/v1/orders/'.self::ID_RE.'$#',        'expedicao:write'],
        ['DELETE', '#^/v1/orders/'.self::ID_RE.'$#',        'expedicao:manage'],
        ['POST',   '#^/v1/orders/'.self::ID_RE.'/publish$#', 'expedicao:manage'],
        ['POST',   '#^/v1/orders/'.self::ID_RE.'/dispatch$#', 'expedicao:dispatch'],
    ];

    /**
     * Normaliza o caminho antes de decidir: só path absoluto sem query, sem
     * `..`/`.`, sem `//`, sem encoding (`%`), barra invertida ou controle.
     * `null` = caminho malformado (negar).
     */
    public static function normalizarCaminho(string $caminho): ?string
    {
        $caminho = trim($caminho);
        if ($caminho === '') {
            return null;
        }
        $path = parse_url($caminho, PHP_URL_PATH);
        if (!is_string($path) || $path === '') {
            return null;
        }
        $path = '/' . ltrim($path, '/');
        if (preg_match('/[%\x00-\x20\x7f\\\\?#]/', $path) === 1) {
            return null;
        }
        if (str_contains($path, '//') || preg_match('#(^|/)\.\.?(/|$)#', $path) === 1) {
            return null;
        }

        return $path;
    }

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
        $normalizado = self::normalizarCaminho($caminho);
        if ($normalizado === null) {
            return false;
        }
        foreach (self::REGRAS as [$metodoRegra, $padrao, $escopo]) {
            if ($metodo !== $metodoRegra || preg_match($padrao, $normalizado) !== 1) {
                continue;
            }

            return in_array($escopo, $token['scopes'], true);
        }

        // Default-deny: nada fora da allowlist (inclusive /v1/... perigoso, tracker
        // com token nexus-sso, /int/**, health, source/legal, oauth e socket).
        return false;
    }
}
