<?php

namespace App\Support\Expedicao\P4204;

/**
 * Erro de contrato P4.2-04 (status HTTP, código estável, mensagem fixa e
 * erros por campo opcionais). Nunca carrega valor recebido/PII.
 */
final class Erro extends \RuntimeException
{
    /** @param array<string, string> $erros */
    public function __construct(
        public readonly int $status,
        public readonly string $codigo,
        public readonly ?string $mensagem = null,
        public readonly array $erros = [],
        public readonly ?int $retryAfter = null
    ) {
        parent::__construct($mensagem ?? self::mensagemPadrao($codigo));
    }

    public static function mensagemPadrao(string $codigo): string
    {
        return match ($codigo) {
            'nao_encontrado'       => 'Não encontrado.',
            'modulo_desativado'    => 'Módulo desativado para a organização.',
            'nao_autorizado'       => 'Não autorizado.',
            'credencial_nao_permitida' => 'Esta rota exige a API key da organização.',
            'sem_organizacao'      => 'Contexto de organização ausente.',
            'indisponivel'         => 'Serviço indisponível.',
            'muitas_requisicoes'   => 'Muitas requisições.',
            'invalid_request'      => 'Requisição inválida.',
            'json_invalido'        => 'Bad Request.',
            'payload_invalido'     => 'Payload inválido.',
            'payload_muito_grande' => 'Payload Too Large.',
            'content_type_invalido' => 'Unsupported Media Type.',
            'filtro_invalido'      => 'Parâmetros inválidos.',
            'janela_invalida'      => 'Janela inválida.',
            'cursor_invalido'      => 'Cursor inválido.',
            'idempotency_key_invalida' => 'Idempotency-Key inválida.',
            default                => 'Conflito.',
        };
    }

    /** @param array<string, string> $erros */
    public static function payload(array $erros): self
    {
        return new self(422, 'payload_invalido', 'Payload inválido.', $erros);
    }

    public static function naoEncontrado(): self
    {
        return new self(404, 'nao_encontrado', 'Não encontrado.');
    }
}
