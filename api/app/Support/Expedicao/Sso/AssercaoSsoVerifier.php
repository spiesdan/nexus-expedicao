<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// A-03b: validação da asserção JWT assimétrica curta Nexus -> zona AGPL.
// Mesmo contrato de lib/expedicao-bff/sso.ts (Nexus): allowlist EdDSA/ES256,
// kid fechado no mapa de chaves públicas por env, claims estritos, papéis e
// escopos fechados, exp <= 60 s sem carência e tolerância <= 30 s. Mensagem de
// resposta é uniforme; o motivo fica só no objeto da exceção para log interno.

namespace App\Support\Expedicao\Sso;

use OpenSSLAsymmetricKey;
use RuntimeException;

final class SsoIndisponivelException extends RuntimeException
{
}

final class AssercaoSsoInvalidaException extends RuntimeException
{
    public function __construct(public readonly string $motivo)
    {
        parent::__construct('Asserção SSO inválida.');
    }
}

final class AssercaoSsoVerifier
{
    public const ISS = 'nexus';
    public const AUD = 'expedicao';
    public const TTL_MAX_SEGUNDOS = 60;
    public const TOLERANCIA_MAX_SEGUNDOS = 30;
    public const SCOPES = [
        'expedicao:read',
        'expedicao:write',
        'expedicao:dispatch',
        'expedicao:manage',
    ];
    public const SCOPES_POR_PAPEL = [
        'viewer'  => ['expedicao:read'],
        'agent'   => ['expedicao:read', 'expedicao:write', 'expedicao:dispatch'],
        'manager' => ['expedicao:read', 'expedicao:write', 'expedicao:dispatch', 'expedicao:manage'],
    ];
    public const ALGORITMOS = ['EdDSA', 'ES256'];
    private const UUID_RE = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i';

    /** @var array<string, array{alg:string, chave:OpenSSLAsymmetricKey}>|null */
    private ?array $chaves = null;
    private string $kidAtivo = '';

    /**
     * Configuração fail-closed: mapa fechado kid => chave pública. Sem chave
     * válida, JSON inválido, alg fora da allowlist ou kid ativo ausente => 503.
     *
     * @return array<string, array{alg:string, chave:OpenSSLAsymmetricKey}>
     */
    public function chaves(): array
    {
        if ($this->chaves !== null) {
            return $this->chaves;
        }

        $bruto = config('expedicao.sso.public_keys', '');
        $mapa = $bruto;
        if (is_string($mapa)) {
            $mapa = trim($mapa);
            if ($mapa === '') {
                throw new SsoIndisponivelException('Chaves públicas SSO ausentes.');
            }
            try {
                $mapa = json_decode($mapa, true, 512, JSON_THROW_ON_ERROR);
            } catch (\JsonException) {
                throw new SsoIndisponivelException('EXPEDICAO_SSO_JWT_PUBLIC_KEYS não é JSON válido.');
            }
        }
        if (!is_array($mapa) || $mapa === [] || array_is_list($mapa)) {
            throw new SsoIndisponivelException('EXPEDICAO_SSO_JWT_PUBLIC_KEYS deve ser um objeto kid => chave.');
        }

        $chaves = [];
        foreach ($mapa as $kidBruto => $valor) {
            $kid = trim((string) $kidBruto);
            if ($kid === '' || strlen($kid) > 64 || $kid !== (string) $kidBruto) {
                throw new SsoIndisponivelException('kid inválido no mapa de chaves SSO.');
            }
            if (!is_array($valor) || array_is_list($valor)) {
                throw new SsoIndisponivelException('Entrada de chave SSO inválida.');
            }
            if (array_diff(array_keys($valor), ['alg', 'public_key_pem']) !== []) {
                throw new SsoIndisponivelException('Entrada de chave SSO com campo extra.');
            }
            $alg = $valor['alg'] ?? null;
            if (!is_string($alg) || !in_array($alg, self::ALGORITMOS, true)) {
                throw new SsoIndisponivelException('Alg não permitido no mapa de chaves SSO.');
            }
            $pem = $valor['public_key_pem'] ?? null;
            if (!is_string($pem) || trim($pem) === '' || strlen($pem) > 8192) {
                throw new SsoIndisponivelException('public_key_pem ausente/inválido.');
            }
            $chave = @openssl_pkey_get_public($pem);
            if (!$chave instanceof OpenSSLAsymmetricKey) {
                throw new SsoIndisponivelException('public_key_pem não pôde ser lida.');
            }
            $detalhes = openssl_pkey_get_details($chave);
            if (!is_array($detalhes)) {
                throw new SsoIndisponivelException('Detalhes da chave SSO indisponíveis.');
            }
            if ($alg === 'EdDSA') {
                if (!isset($detalhes['ed25519']) || ($detalhes['type'] ?? null) === OPENSSL_KEYTYPE_EC) {
                    throw new SsoIndisponivelException("Chave \"{$kid}\" não é Ed25519.");
                }
            } else {
                if (($detalhes['type'] ?? null) !== OPENSSL_KEYTYPE_EC
                    || ($detalhes['ec']['curve_name'] ?? null) !== 'prime256v1') {
                    throw new SsoIndisponivelException("Chave \"{$kid}\" não é EC P-256.");
                }
            }
            $chaves[$kid] = ['alg' => $alg, 'chave' => $chave];
        }
        if ($chaves === []) {
            throw new SsoIndisponivelException('Mapa de chaves SSO vazio.');
        }

        $ativo = trim((string) config('expedicao.sso.active_kid', 'v1')) ?: 'v1';
        if (!isset($chaves[$ativo])) {
            throw new SsoIndisponivelException('EXPEDICAO_SSO_JWT_KID não está no mapa de chaves.');
        }
        $this->kidAtivo = $ativo;
        $this->chaves = $chaves;

        return $chaves;
    }

    public function kidAtivo(): string
    {
        $this->chaves();

        return $this->kidAtivo;
    }

    public function disponivel(): bool
    {
        try {
            $this->chaves();

            return true;
        } catch (\Throwable) {
            return false;
        }
    }

    /**
     * Valida a asserção JWS compacta. Devolve os claims já tipados.
     *
     * @return array{iss:string, aud:string, sub:string, company_uuid:string, org_id:string, role:string, scope:list<string>, jti:string, iat:int, nbf:int, exp:int, kid:string, alg:string}
     */
    public function verificar(string $token, ?int $agora = null): array
    {
        $chaves = $this->chaves();

        if (strlen($token) < 20 || strlen($token) > 8192) {
            throw new AssercaoSsoInvalidaException('formato');
        }
        $partes = explode('.', $token);
        if (count($partes) !== 3 || $partes[0] === '' || $partes[1] === '' || $partes[2] === '') {
            throw new AssercaoSsoInvalidaException('formato');
        }
        [$hB64, $pB64, $sB64] = $partes;

        $headerBuf = $this->b64url($hB64);
        $payloadBuf = $this->b64url($pB64);
        $assinatura = $this->b64url($sB64);
        if ($headerBuf === null || $payloadBuf === null || $assinatura === null) {
            throw new AssercaoSsoInvalidaException('codificacao');
        }

        try {
            $header = json_decode($headerBuf, true, 32, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw new AssercaoSsoInvalidaException('header_json');
        }
        if (!is_array($header) || array_is_list($header)) {
            throw new AssercaoSsoInvalidaException('header_json');
        }
        $alg = $header['alg'] ?? null;
        if ($alg === 'none' || !is_string($alg) || !in_array($alg, self::ALGORITMOS, true)) {
            throw new AssercaoSsoInvalidaException('alg_nao_permitido');
        }
        if (array_diff(array_keys($header), ['alg', 'kid', 'typ']) !== []) {
            throw new AssercaoSsoInvalidaException('header_invalido');
        }
        if (array_key_exists('typ', $header) && $header['typ'] !== 'JWT') {
            throw new AssercaoSsoInvalidaException('header_invalido');
        }
        $kid = $header['kid'] ?? null;
        if (!is_string($kid) || $kid === '' || $kid !== trim($kid) || strlen($kid) > 64) {
            throw new AssercaoSsoInvalidaException('header_invalido');
        }
        if (!isset($chaves[$kid])) {
            throw new AssercaoSsoInvalidaException('kid_desconhecido');
        }
        $chave = $chaves[$kid];
        if ($chave['alg'] !== $alg) {
            throw new AssercaoSsoInvalidaException('alg_divergente');
        }

        if (!$this->assinaturaConfere($alg, $hB64 . '.' . $pB64, $assinatura, $chave['chave'])) {
            throw new AssercaoSsoInvalidaException('assinatura_invalida');
        }

        try {
            $payload = json_decode($payloadBuf, true, 32, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw new AssercaoSsoInvalidaException('claims_json');
        }
        if (!is_array($payload) || array_is_list($payload)) {
            throw new AssercaoSsoInvalidaException('claims_json');
        }
        $esperadas = [
            'iss', 'aud', 'sub', 'company_uuid', 'org_id', 'role', 'scope',
            'jti', 'iat', 'nbf', 'exp',
        ];
        if (array_diff(array_keys($payload), $esperadas) !== []
            || array_diff($esperadas, array_keys($payload)) !== []) {
            throw new AssercaoSsoInvalidaException('claims_invalidos');
        }

        $claims = $this->validarClaims($payload, $agora ?? time());
        $claims['kid'] = $kid;
        $claims['alg'] = $alg;

        return $claims;
    }

    /**
     * @param array<string, mixed> $p
     * @return array{iss:string, aud:string, sub:string, company_uuid:string, org_id:string, role:string, scope:list<string>, jti:string, iat:int, nbf:int, exp:int}
     */
    private function validarClaims(array $p, int $agora): array
    {
        if (($p['iss'] ?? null) !== self::ISS || ($p['aud'] ?? null) !== self::AUD) {
            throw new AssercaoSsoInvalidaException('iss_aud');
        }
        foreach (['sub', 'company_uuid', 'org_id', 'jti'] as $campo) {
            $valor = $p[$campo] ?? null;
            if (!is_string($valor) || !preg_match(self::UUID_RE, $valor)) {
                throw new AssercaoSsoInvalidaException('claims_invalidos');
            }
        }
        $role = $p['role'] ?? null;
        if (!is_string($role) || !isset(self::SCOPES_POR_PAPEL[$role])) {
            throw new AssercaoSsoInvalidaException('papel_invalido');
        }
        $scope = $p['scope'] ?? null;
        if (!is_array($scope) || array_is_list($scope) === false || $scope === [] || count($scope) > count(self::SCOPES)) {
            throw new AssercaoSsoInvalidaException('escopo_invalido');
        }
        foreach ($scope as $s) {
            if (!is_string($s) || !in_array($s, self::SCOPES, true)) {
                throw new AssercaoSsoInvalidaException('escopo_invalido');
            }
        }
        if (count(array_unique($scope)) !== count($scope)) {
            throw new AssercaoSsoInvalidaException('escopo_duplicado');
        }
        $esperado = self::SCOPES_POR_PAPEL[$role];
        $a = $scope;
        $b = $esperado;
        sort($a);
        sort($b);
        if ($a !== $b) {
            throw new AssercaoSsoInvalidaException('escopo_incompativel_com_papel');
        }
        foreach (['iat', 'nbf', 'exp'] as $campo) {
            if (!is_int($p[$campo] ?? null)) {
                throw new AssercaoSsoInvalidaException('tempo_invalido');
            }
        }
        $iat = $p['iat'];
        $nbf = $p['nbf'];
        $exp = $p['exp'];
        if ($exp <= $iat) {
            throw new AssercaoSsoInvalidaException('exp_antes_de_iat');
        }
        if ($exp - $iat > self::TTL_MAX_SEGUNDOS) {
            throw new AssercaoSsoInvalidaException('exp_longo');
        }
        if ($exp <= $agora) {
            throw new AssercaoSsoInvalidaException('expirada');
        }
        if ($nbf > $agora + self::TOLERANCIA_MAX_SEGUNDOS) {
            throw new AssercaoSsoInvalidaException('nbf_futuro');
        }
        if ($iat > $agora + self::TOLERANCIA_MAX_SEGUNDOS) {
            throw new AssercaoSsoInvalidaException('iat_futuro');
        }
        if ($nbf > $iat + self::TOLERANCIA_MAX_SEGUNDOS) {
            throw new AssercaoSsoInvalidaException('nbf_depois_de_iat');
        }

        return [
            'iss'          => $p['iss'],
            'aud'          => $p['aud'],
            'sub'          => $p['sub'],
            'company_uuid' => $p['company_uuid'],
            'org_id'       => $p['org_id'],
            'role'         => $role,
            'scope'        => array_values($scope),
            'jti'          => $p['jti'],
            'iat'          => $iat,
            'nbf'          => $nbf,
            'exp'          => $exp,
        ];
    }

    private function assinaturaConfere(string $alg, string $entrada, string $assinatura, OpenSSLAsymmetricKey $chave): bool
    {
        try {
            $dados = $entrada;
            if ($alg === 'EdDSA') {
                if (strlen($assinatura) !== 64) {
                    return false;
                }

                return openssl_verify($dados, $assinatura, $chave, 0) === 1;
            }
            if (strlen($assinatura) !== 64) {
                return false;
            }
            $der = $this->ecRawParaDer($assinatura);
            if ($der === null) {
                return false;
            }

            return openssl_verify($dados, $der, $chave, OPENSSL_ALGO_SHA256) === 1;
        } catch (\Throwable) {
            return false;
        }
    }

    /** Converte assinatura JWS ES256 (r||s, 64 bytes) para DER ECDSA-Sig-Value. */
    private function ecRawParaDer(string $raw): ?string
    {
        $r = ltrim(substr($raw, 0, 32), "\0");
        $s = ltrim(substr($raw, 32, 32), "\0");
        if ($r === '') {
            $r = "\0";
        }
        if ($s === '') {
            $s = "\0";
        }
        if ((ord($r[0]) & 0x80) !== 0) {
            $r = "\0" . $r;
        }
        if ((ord($s[0]) & 0x80) !== 0) {
            $s = "\0" . $s;
        }
        $corpo = "\x02" . chr(strlen($r)) . $r . "\x02" . chr(strlen($s)) . $s;
        if (strlen($corpo) > 127) {
            return null;
        }

        return "\x30" . chr(strlen($corpo)) . $corpo;
    }

    private function b64url(string $parte): ?string
    {
        if ($parte === '' || !preg_match('/^[A-Za-z0-9_-]+$/', $parte)) {
            return null;
        }
        $resto = strlen($parte) % 4;
        if ($resto === 1) {
            return null;
        }
        $b64 = strtr($parte, '-_', '+/');
        if ($resto > 0) {
            $b64 .= str_repeat('=', 4 - $resto);
        }
        $out = base64_decode($b64, true);

        return $out === false ? null : $out;
    }
}
