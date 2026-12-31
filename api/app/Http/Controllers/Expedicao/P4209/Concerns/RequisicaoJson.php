<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 — settings/flags).
// Contrato de entrada fail-closed dos endpoints P4.2-09: só JSON, corpo
// limitado, objeto JSON (nunca lista), respostas no-store e ator da auditoria
// resolvido no servidor.

namespace App\Http\Controllers\Expedicao\P4209\Concerns;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

trait RequisicaoJson
{
    /** @var array<string, string> */
    private array $cabecalhosSemCache = [
        'Cache-Control'          => 'no-store, private',
        'Pragma'                 => 'no-cache',
        'X-Content-Type-Options' => 'nosniff',
    ];

    protected function respostaJson(array $payload, int $status = 200): JsonResponse
    {
        return response()->json($payload, $status, $this->cabecalhosSemCache);
    }

    protected function erroJson(string $mensagem, int $status, string $codigo, array $erros = []): JsonResponse
    {
        $corpo = ['error' => $mensagem, 'codigo' => $codigo];
        if ($erros !== []) {
            $corpo['erros'] = $erros;
        }

        return $this->respostaJson($corpo, $status);
    }

    /**
     * Lê o corpo JSON (objeto obrigatório). Devolve array associativo ou já a
     * resposta de erro (415/413/400/422) pronta para retornar.
     *
     * @return array<string, mixed>|JsonResponse
     */
    protected function lerObjetoJson(Request $request): array|JsonResponse
    {
        $contentType = strtolower(trim(explode(';', (string) $request->header('Content-Type', ''))[0] ?? ''));
        if ($contentType !== 'application/json') {
            return $this->erroJson('Unsupported Media Type.', 415, 'content_type_invalido');
        }

        $raw = $request->getContent();
        if (!is_string($raw) || $raw === '') {
            return $this->erroJson('Bad Request.', 400, 'json_invalido');
        }

        $maxBytes = max(1, (int) config('expedicao_p4209.max_body_bytes', 16384));
        if (strlen($raw) > $maxBytes) {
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

    /**
     * Ator da auditoria resolvido no servidor: usuário autenticado (PAT/SSO)
     * ou API key da organização (sem usuário). Nunca vem do corpo.
     *
     * @return array{tipo: string, uuid: ?string}
     */
    protected function atorDaRequisicao(Request $request): array
    {
        $user = $request->user();
        if (is_object($user) && isset($user->uuid) && is_string($user->uuid) && $user->uuid !== '') {
            return ['tipo' => 'usuario', 'uuid' => $user->uuid];
        }

        return ['tipo' => 'api_key', 'uuid' => null];
    }

    protected function limiteAuditoria(Request $request): int
    {
        $max = (int) config('expedicao_p4209.auditoria_limite_max', 200);
        $limite = $request->query('limite', 50);
        if (is_string($limite) && ctype_digit($limite)) {
            return max(1, min($max, (int) $limite));
        }

        return min($max, 50);
    }
}
