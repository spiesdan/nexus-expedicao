<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-08 — rastreio/portal).
// Contrato JSON fail-closed (415/413/400/422), respostas no-store e ator
// resolvido no servidor (nunca do corpo).

namespace App\Http\Controllers\Expedicao\P4208;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

trait ContratoJson
{
    /** @var array<string, string> */
    private array $headersBase = [
        'Cache-Control'          => 'no-store, private',
        'Pragma'                 => 'no-cache',
        'X-Content-Type-Options' => 'nosniff',
        'Referrer-Policy'        => 'no-referrer',
    ];

    protected function respostaJson(array $payload, int $status = 200, array $headersExtra = []): JsonResponse
    {
        return response()->json($payload, $status, $this->headersBase + $headersExtra);
    }

    protected function erroJson(string $mensagem, int $status, string $codigo, array $erros = [], ?int $retryAfter = null): JsonResponse
    {
        $corpo = ['error' => $mensagem, 'codigo' => $codigo];
        if ($erros !== []) {
            $corpo['erros'] = $erros;
        }
        $extra = $retryAfter !== null ? ['Retry-After' => (string) max(1, $retryAfter)] : [];

        return $this->respostaJson($corpo, $status, $extra);
    }

    /**
     * @return array<string, mixed>|JsonResponse
     */
    protected function lerObjetoJson(Request $request, ?int $maxBytes = null): array|JsonResponse
    {
        $contentType = strtolower(trim(explode(';', (string) $request->header('Content-Type', ''))[0] ?? ''));
        if ($contentType !== 'application/json') {
            return $this->erroJson('Unsupported Media Type.', 415, 'content_type_invalido');
        }
        $raw = $request->getContent();
        if (!is_string($raw) || $raw === '') {
            return $this->erroJson('Bad Request.', 400, 'json_invalido');
        }
        $maxBytes ??= (int) config('expedicao_p4208.max_body_bytes', 16384);
        if (strlen($raw) > max(1, $maxBytes)) {
            return $this->erroJson('Payload Too Large.', 413, 'payload_muito_grande');
        }
        try {
            $objeto = json_decode($raw, false, 32, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            return $this->erroJson('Bad Request.', 400, 'json_invalido');
        }
        if (!$objeto instanceof \stdClass) {
            return $this->erroJson('Envie um objeto JSON.', 422, 'payload_invalido');
        }
        try {
            $assoc = json_decode($raw, true, 32, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            return $this->erroJson('Bad Request.', 400, 'json_invalido');
        }

        return is_array($assoc) ? $assoc : [];
    }

    /** @return array{tipo:string, uuid:?string} */
    protected function atorDaRequisicao(Request $request): array
    {
        $user = $request->user();
        if (is_object($user) && isset($user->uuid) && is_string($user->uuid) && $user->uuid !== '') {
            return ['tipo' => 'usuario', 'uuid' => $user->uuid];
        }

        return ['tipo' => 'api_key', 'uuid' => null];
    }
}
