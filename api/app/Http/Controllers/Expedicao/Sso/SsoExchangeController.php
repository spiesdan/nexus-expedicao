<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// A-03b: POST /int/v1/expedicao/sso/exchange — troca interna da asserção JWT
// curta Nexus por token curto de usuário Fleetbase (Sanctum PAT, 900..1800 s).
// Só corpo {assertion}; 401/403 uniforme sem detalhe; 503 fail-closed sem
// chave/cache; 429 + Retry-After; Cache-Control: no-store; nunca loga segredo.

namespace App\Http\Controllers\Expedicao\Sso;

use App\Support\Expedicao\Sso\AssercaoSsoInvalidaException;
use App\Support\Expedicao\Sso\AssercaoSsoVerifier;
use App\Support\Expedicao\Sso\CacheCompartilhado;
use App\Support\Expedicao\Sso\EmissorTokenSso;
use App\Support\Expedicao\Sso\SsoIndisponivelException;
use App\Support\Expedicao\Sso\SsoVinculoInvalidoException;
use Fleetbase\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class SsoExchangeController extends Controller
{
    private const NO_STORE = [
        'Cache-Control'          => 'no-store',
        'Pragma'                 => 'no-cache',
        'X-Content-Type-Options' => 'nosniff',
    ];

    public function exchange(Request $request, AssercaoSsoVerifier $verifier, EmissorTokenSso $emissor): JsonResponse
    {
        try {
            $verifier->chaves();
            $ttl = (int) config('expedicao.sso.token_ttl', 1200);
            if ($ttl < 900 || $ttl > 1800) {
                throw new SsoIndisponivelException('TTL SSO fora de 900..1800 s.');
            }
            CacheCompartilhado::exigirDisponivel();
        } catch (\Throwable) {
            return $this->indisponivel();
        }

        $rate = (array) config('expedicao.sso.rate', []);
        $janela = max(1, (int) ($rate['window'] ?? 60));
        $ip = (string) ($request->ip() ?? 'desconhecido');

        [$espera, $falha] = $this->tentarLimitar('sso:pre:ip:' . CacheCompartilhado::hashCurto($ip), (int) ($rate['pre_ip'] ?? 120), $janela);
        if ($falha !== null) {
            return $falha;
        }
        if ($espera !== null) {
            return $this->muitasRequisicoes($espera);
        }

        $contentType = strtolower(trim(explode(';', (string) $request->header('Content-Type', ''))[0] ?? ''));
        if ($contentType !== 'application/json') {
            return $this->erro('Unsupported Media Type.', 415);
        }

        $raw = $request->getContent();
        $maxBytes = max(1, (int) config('expedicao.sso.max_body_bytes', 16384));
        if (!is_string($raw) || strlen($raw) > $maxBytes) {
            return $this->erro('Payload Too Large.', 413);
        }

        try {
            $body = json_decode($raw, true, 32, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            return $this->erro('Bad Request.', 400);
        }
        if (!is_array($body) || array_is_list($body) || array_keys($body) !== ['assertion']) {
            return $this->erro('Unprocessable Entity.', 422);
        }
        $assertion = $body['assertion'];
        if (!is_string($assertion) || strlen($assertion) < 20 || strlen($assertion) > 8192) {
            return $this->erro('Unprocessable Entity.', 422);
        }

        try {
            $claims = $verifier->verificar($assertion);
        } catch (SsoIndisponivelException) {
            return $this->indisponivel();
        } catch (AssercaoSsoInvalidaException $e) {
            [$esperaInvalido, $falha] = $this->tentarLimitar(
                'sso:invalido:ip:' . CacheCompartilhado::hashCurto($ip),
                (int) ($rate['invalid'] ?? 60),
                $janela
            );
            if ($falha !== null) {
                return $falha;
            }
            if ($esperaInvalido === null) {
                [$esperaInvalido, $falha] = $this->tentarLimitar(
                    'sso:invalido:global',
                    (int) ($rate['invalid_global'] ?? 120),
                    $janela
                );
                if ($falha !== null) {
                    return $falha;
                }
            }
            if ($esperaInvalido !== null) {
                return $this->muitasRequisicoes($esperaInvalido);
            }
            Log::warning('expedicao.sso.asserção_invalida', ['motivo' => $e->motivo]);

            return $this->naoAutorizado();
        } catch (\Throwable) {
            return $this->indisponivel();
        }

        [$esperaValido, $falha] = $this->tentarLimitar(
            'sso:valido:org:' . $claims['org_id'] . ':sub:' . $claims['sub'],
            (int) ($rate['valid'] ?? 120),
            $janela
        );
        if ($falha !== null) {
            return $falha;
        }
        if ($esperaValido !== null) {
            return $this->muitasRequisicoes($esperaValido);
        }

        try {
            if (!CacheCompartilhado::consumirJti($claims['jti'], 120)) {
                Log::warning('expedicao.sso.jti_reutilizado', ['jti' => $claims['jti']]);

                return $this->naoAutorizado();
            }
        } catch (\Throwable) {
            return $this->indisponivel();
        }

        try {
            $emitido = $emissor->emitir($claims);
            if (!is_array($emitido) || !isset($emitido['token'], $emitido['expires_in'])
                || !is_string($emitido['token']) || preg_match('/\s/', $emitido['token']) === 1) {
                throw new SsoIndisponivelException('Resposta do emissor inválida.');
            }
        } catch (SsoVinculoInvalidoException $e) {
            Log::warning('expedicao.sso.vinculo_invalido', ['motivo' => $e->motivo]);

            return $this->naoAutorizado();
        } catch (\Throwable) {
            return $this->indisponivel();
        }

        // Resposta EXATA {token, expires_in}: o schema Zod do BFF Nexus é strict.
        return response()->json(
            [
                'token'      => $emitido['token'],
                'expires_in' => (int) $emitido['expires_in'],
            ],
            200,
            self::NO_STORE
        );
    }

    /** @return array{0: int|null, 1: JsonResponse|null} */
    private function tentarLimitar(string $chave, int $maximo, int $janela): array
    {
        try {
            return [CacheCompartilhado::permitir($chave, $maximo, $janela), null];
        } catch (\Throwable) {
            return [null, $this->indisponivel()];
        }
    }

    private function naoAutorizado(): JsonResponse
    {
        return $this->erro('Credencial inválida.', 401);
    }

    private function indisponivel(): JsonResponse
    {
        return $this->erro('Troca SSO indisponível.', 503);
    }

    private function muitasRequisicoes(int $espera): JsonResponse
    {
        return response()->json(['error' => 'Muitas requisições.'], 429, self::NO_STORE + [
            'Retry-After' => (string) max(1, $espera),
        ]);
    }

    private function erro(string $mensagem, int $status): JsonResponse
    {
        return response()->json(['error' => $mensagem], $status, self::NO_STORE);
    }
}
