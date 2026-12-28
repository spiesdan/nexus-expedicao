<?php

namespace Tests\Unit\Support\Expedicao\Sso;

use App\Support\Expedicao\Sso\AssercaoSsoInvalidaException;
use App\Support\Expedicao\Sso\AssercaoSsoVerifier;
use App\Support\Expedicao\Sso\SsoIndisponivelException;
use Tests\TestCase;

/**
 * A-03b: validação da asserção JWT curta Nexus -> zona (EdDSA/ES256, claims
 * estritos, tempo/escopo/papel). Sem banco e sem chaves reais: gera pares
 * efêmeros no próprio teste.
 */
class AssercaoSsoVerifierTest extends TestCase
{
    private const ORG = '0a000000-0000-4000-8000-0000000000aa';
    private const COMPANY = 'a0000000-0000-4000-8000-000000000001';
    private const USER = 'e0000000-0000-4000-8000-0000000000a1';
    private const JTI = 'f0000000-0000-4000-8000-000000000001';

    /** @var array<string, array{alg:string, priv:mixed, pub:string}> */
    private array $chaves = [];
    private int $agora = 1798500000;

    protected function setUp(): void
    {
        parent::setUp();
        $this->agora = time();
        $this->chaves = [
            'ed' => $this->gerarEd25519(),
            'ec' => $this->gerarP256(),
        ];
        $mapa = [];
        foreach ($this->chaves as $kid => $c) {
            $mapa[$kid] = ['alg' => $c['alg'], 'public_key_pem' => $c['pub']];
        }
        config([
            'expedicao.sso.public_keys' => json_encode($mapa),
            'expedicao.sso.active_kid'  => 'ed',
        ]);
    }

    private function gerarEd25519(): array
    {
        $priv = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_ED25519]);
        $this->assertNotFalse($priv);
        $detalhes = openssl_pkey_get_details($priv);

        return ['alg' => 'EdDSA', 'priv' => $priv, 'pub' => $detalhes['key']];
    }

    private function gerarP256(): array
    {
        $priv = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
        $this->assertNotFalse($priv);
        $detalhes = openssl_pkey_get_details($priv);

        return ['alg' => 'ES256', 'priv' => $priv, 'pub' => $detalhes['key']];
    }

    private function b64url(string $d): string
    {
        return rtrim(strtr(base64_encode($d), '+/', '-_'), '=');
    }

    private function derParaRaw(string $der): string
    {
        $pos = 2;
        $this->assertSame(0x30, ord($der[0]));
        if ((ord($der[1]) & 0x80) !== 0) {
            $pos = 3;
        }
        $this->assertSame(0x02, ord($der[$pos]));
        $rLen = ord($der[$pos + 1]);
        $r = substr($der, $pos + 2, $rLen);
        $pos += 2 + $rLen;
        $this->assertSame(0x02, ord($der[$pos]));
        $sLen = ord($der[$pos + 1]);
        $s = substr($der, $pos + 2, $sLen);
        $r = ltrim($r, "\0");
        $s = ltrim($s, "\0");

        return str_pad($r, 32, "\0", STR_PAD_LEFT).str_pad($s, 32, "\0", STR_PAD_LEFT);
    }

    private function jwt(array $claims = [], array $header = [], ?string $kid = 'ed', ?string $alg = null, int $iat = null, int $ttl = 45): string
    {
        $iat ??= $this->agora;
        $c = array_replace([
            'iss'          => 'nexus',
            'aud'          => 'expedicao',
            'sub'          => self::USER,
            'company_uuid' => self::COMPANY,
            'org_id'       => self::ORG,
            'role'         => 'manager',
            'scope'        => ['expedicao:read', 'expedicao:write', 'expedicao:dispatch', 'expedicao:manage'],
            'jti'          => self::JTI,
            'iat'          => $iat,
            'nbf'          => $iat,
            'exp'          => $iat + $ttl,
        ], $claims);
        $kid ??= 'ed';
        $alg ??= $this->chaves[$kid]['alg'] ?? 'EdDSA';
        $h = array_replace(['alg' => $alg, 'kid' => $kid, 'typ' => 'JWT'], $header);
        $entrada = $this->b64url(json_encode($h, JSON_UNESCAPED_SLASHES))
            .'.'.$this->b64url(json_encode($c, JSON_UNESCAPED_SLASHES));
        $priv = $this->chaves[$kid]['priv'] ?? $this->chaves['ed']['priv'];
        if ($alg === 'EdDSA') {
            openssl_sign($entrada, $sig, $priv, 0);
        } else {
            openssl_sign($entrada, $sigDer, $priv, OPENSSL_ALGO_SHA256);
            $sig = $this->derParaRaw($sigDer);
        }

        return $entrada.'.'.$this->b64url($sig);
    }

    private function motivo(string $jwt): string
    {
        try {
            (new AssercaoSsoVerifier())->verificar($jwt, $this->agora);
            $this->fail('asserção deveria ser recusada');
        } catch (AssercaoSsoInvalidaException $e) {
            return $e->motivo;
        }
    }

    public function test_eddsa_valido_devolve_claims(): void
    {
        $claims = (new AssercaoSsoVerifier())->verificar($this->jwt(), $this->agora);
        $this->assertSame(self::USER, $claims['sub']);
        $this->assertSame('manager', $claims['role']);
        $this->assertSame('ed', $claims['kid']);
        $this->assertSame('EdDSA', $claims['alg']);
    }

    public function test_es256_valido_devolve_claims(): void
    {
        $claims = (new AssercaoSsoVerifier())->verificar($this->jwt(['role' => 'viewer', 'scope' => ['expedicao:read']], [], 'ec'), $this->agora);
        $this->assertSame('ec', $claims['kid']);
        $this->assertSame(['expedicao:read'], $claims['scope']);
        $this->assertSame('ES256', $claims['alg']);
    }

    public function test_alg_none_e_hmac_recusados_antes_de_verificar(): void
    {
        $none = $this->b64url(json_encode(['alg' => 'none', 'kid' => 'ed'])).'.'.$this->b64url(json_encode(['sub' => self::USER])).'.';
        $this->assertSame('formato', $this->motivo($none));
        $header = ['alg' => 'HS256', 'kid' => 'ed', 'typ' => 'JWT'];
        $payload = ['iss' => 'nexus'];
        $fake = $this->b64url(json_encode($header)).'.'.$this->b64url(json_encode($payload)).'.'.$this->b64url('assinatura');
        $this->assertSame('alg_nao_permitido', $this->motivo($fake));
    }

    public function test_kid_desconhecido_e_alg_divergente_e_assinatura_adulterada(): void
    {
        $this->assertSame('kid_desconhecido', $this->motivo($this->jwt([], [], 'kid-inexistente', 'EdDSA')));
        $hAlg = $this->b64url(json_encode(['alg' => 'ES256', 'kid' => 'ed', 'typ' => 'JWT']));
        $pAlg = $this->b64url(json_encode([
            'iss' => 'nexus', 'aud' => 'expedicao', 'sub' => self::USER, 'company_uuid' => self::COMPANY,
            'org_id' => self::ORG, 'role' => 'manager',
            'scope' => ['expedicao:read', 'expedicao:write', 'expedicao:dispatch', 'expedicao:manage'],
            'jti' => self::JTI, 'iat' => $this->agora, 'nbf' => $this->agora, 'exp' => $this->agora + 45,
        ]));
        $this->assertSame('alg_divergente', $this->motivo($hAlg.'.'.$pAlg.'.'.$this->b64url(str_repeat('a', 64))));
        $jwt = $this->jwt();
        $partes = explode('.', $jwt);
        $partes[1] = $this->b64url(json_encode(['iss' => 'nexus']));
        $this->assertSame('assinatura_invalida', $this->motivo(implode('.', $partes)));
    }

    public function test_expiracao_e_janela_de_tempo(): void
    {
        $expirada = $this->jwt([], [], 'ed', null, $this->agora - 120, 45);
        $this->assertSame('expirada', $this->motivo($expirada));
        $longa = $this->jwt([], [], 'ed', null, $this->agora, 61);
        $this->assertSame('exp_longo', $this->motivo($longa));
        $nbfFuturo = $this->jwt(['nbf' => $this->agora + 31], [], 'ed', null, $this->agora, 45);
        $this->assertSame('nbf_futuro', $this->motivo($nbfFuturo));
        $iatFuturo = $this->jwt(['iat' => $this->agora + 31, 'nbf' => $this->agora], [], 'ed', null, $this->agora, 45);
        $this->assertSame('iat_futuro', $this->motivo($iatFuturo));
        // tolerância <=30 s é aceita
        $ok = $this->jwt(['nbf' => $this->agora + 20], [], 'ed', null, $this->agora, 45);
        $this->assertSame(self::USER, (new AssercaoSsoVerifier())->verificar($ok, $this->agora)['sub']);
    }

    public function test_claims_estritos_papel_escopo_e_extras(): void
    {
        $this->assertSame('iss_aud', $this->motivo($this->jwt(['iss' => 'outro'])));
        $this->assertSame('iss_aud', $this->motivo($this->jwt(['aud' => 'outro'])));
        $this->assertSame('claims_invalidos', $this->motivo($this->jwt(['sub' => 'nao-uuid'])));
        $this->assertSame('claims_invalidos', $this->motivo($this->jwt(['extra' => true])));
        $this->assertSame('papel_invalido', $this->motivo($this->jwt(['role' => 'admin'])));
        $this->assertSame('escopo_incompativel_com_papel', $this->motivo($this->jwt(['role' => 'viewer'])));
        $this->assertSame('escopo_incompativel_com_papel', $this->motivo($this->jwt(['role' => 'agent', 'scope' => ['expedicao:read']])));
        $this->assertSame('escopo_duplicado', $this->motivo($this->jwt(['role' => 'viewer', 'scope' => ['expedicao:read', 'expedicao:read']])));
        $this->assertSame('tempo_invalido', $this->motivo($this->jwt(['iat' => 'x'])));
    }

    public function test_header_estrito_e_chave_ausente_falham_fechado(): void
    {
        $this->assertSame('header_invalido', $this->motivo($this->jwt([], ['extra' => 1])));
        $this->assertSame('header_invalido', $this->motivo($this->jwt([], ['typ' => 'JOSE'])));
        config(['expedicao.sso.public_keys' => '']);
        try {
            (new AssercaoSsoVerifier())->chaves();
            $this->fail('sem chave deveria falhar');
        } catch (SsoIndisponivelException) {
            $this->assertTrue(true);
        }
        config(['expedicao.sso.public_keys' => json_encode(['ed' => ['alg' => 'EdDSA', 'public_key_pem' => 'nao-pem']])]);
        try {
            (new AssercaoSsoVerifier())->chaves();
            $this->fail('PEM inválido deveria falhar');
        } catch (SsoIndisponivelException) {
            $this->assertTrue(true);
        }
        $mapa = ['ed' => ['alg' => 'EdDSA', 'public_key_pem' => $this->chaves['ed']['pub']]];
        config(['expedicao.sso.public_keys' => json_encode($mapa), 'expedicao.sso.active_kid' => 'outro']);
        try {
            (new AssercaoSsoVerifier())->chaves();
            $this->fail('kid ativo ausente deveria falhar');
        } catch (SsoIndisponivelException) {
            $this->assertTrue(true);
        }
    }
}
