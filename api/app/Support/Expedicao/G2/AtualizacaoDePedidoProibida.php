<?php

// Adicionado pela Expedição Nexus em 2026-12-28 (ver MODIFICATIONS.md).
// ADV-GATE-09: PATCH/PUT /v1/orders/{id} Não pode veicular campos que forçam
// transição/versão ou o gate de publicação fora do fluxo autorizado (POST
// /v1/orders/{id}/publish|dispatch com gate C-08). A checagem é pura e usada
// tanto no middleware global (pega PUT do vendor) quanto no controller G2.

namespace App\Support\Expedicao\G2;

final class AtualizacaoDePedidoProibida
{
    /** Campos que contornam sessão/versão/gate de publicação em PATCH/PUT /v1/orders/{id}. */
    public const CAMPOS = [
        'force',
        'skip_gate',
        'pular_gate',
        'ignorar_pendencias',
        'pular_google_check',
        'force_publish',
        'force_dispatch',
        'skip_dispatch',
        'status',
        'version',
        'versao',
        'dispatch',
        'internal',
        'webhook',
        'replay',
        'bypass',
    ];

    /**
     * Campos proibidos presentes no corpo (comparação sem diferenciar caixa).
     *
     * @param array<string|int, mixed> $dados
     * @return list<string>
     */
    public static function presentes(array $dados): array
    {
        $presentes = [];
        foreach (array_keys($dados) as $chave) {
            $normalizada = strtolower((string) $chave);
            if (in_array($normalizada, self::CAMPOS, true)) {
                $presentes[] = $normalizada;
            }
        }
        sort($presentes);

        return array_values(array_unique($presentes));
    }

    /**
     * Resposta 422 uniforme/no-store (sem eco de valores).
     *
     * @param list<string> $campos
     */
    public static function resposta(array $campos): \Symfony\Component\HttpFoundation\Response
    {
        return response()->json(
            [
                'error' => 'Atualização direta com campos de publicação/gate não é permitida.',
                'campos_proibidos' => $campos,
            ],
            422,
            [
                'Cache-Control' => 'no-store',
                'X-Content-Type-Options' => 'nosniff',
            ]
        );
    }
}
