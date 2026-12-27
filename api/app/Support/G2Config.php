<?php

// Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
// P6/G2 — refs G2_* aceitas pela zona AGPL: somente nomes/booleanos no
// checklist; nenhum valor de segredo/PII e lido para log, arquivo ou resposta.

namespace App\Support;

use RuntimeException;

final class G2Config
{
    /**
     * Refs G2_* consumidas pela zona. O contrato do runner
     * (G2_CONTAGENS_URL > G2_CONTAGENS_CMD > G2_CONTAGENS_ARQUIVO) e externo ao
     * app: a zona e chamada por G2_CONTAGENS_CMD via scripts/staging/g2-contagens.sh.
     *
     * @var array<string, array{consumidor:string, obrigatoria:bool, segredo:bool, descricao:string}>
     */
    public const REFS_ZONA = [
        'G2_CONTAGENS_FIXTURES' => [
            'consumidor'  => 'zona',
            'obrigatoria' => true,
            'segredo'     => false,
            'descricao'   => 'Caminho read-only do fixtures-g2.json sintetico (v1.6) montado no servico da zona',
        ],
    ];

    /**
     * Fail-closed: sem G2_CONTAGENS_FIXTURES (ou arquivo ilegivel) a fonte viva
     * de contagens nao roda; nao existe caminho default da aplicacao.
     */
    public static function fixturesPath(): string
    {
        $path = trim((string) config('expedicao.g2.fixtures_path', ''));
        if ($path === '') {
            throw new RuntimeException('P6/G2 fail-closed: G2_CONTAGENS_FIXTURES ausente.');
        }
        if (!is_file($path) || !is_readable($path)) {
            throw new RuntimeException('P6/G2 fail-closed: G2_CONTAGENS_FIXTURES ausente ou ilegivel.');
        }

        return $path;
    }

    /**
     * Checklist de presenca apenas por nome + booleano; nunca devolve valores.
     *
     * @return array{schema:string, escopo:string, refs:list<array{nome:string, consumidor:string, obrigatoria:bool, segredo:bool, presente:bool, valida:bool}>}
     */
    public static function checklist(): array
    {
        $refs = [];
        $path = trim((string) config('expedicao.g2.fixtures_path', ''));
        foreach (self::REFS_ZONA as $nome => $meta) {
            $presente = $path !== '';
            $valida = $presente && is_file($path) && is_readable($path);
            $refs[] = [
                'nome'        => $nome,
                'consumidor'  => $meta['consumidor'],
                'obrigatoria' => $meta['obrigatoria'],
                'segredo'     => $meta['segredo'],
                'presente'    => $presente,
                'valida'      => $valida,
            ];
        }

        return [
            'schema'     => 'g2-refs-v1',
            'escopo'     => 'zona AGPL',
            'refs'       => $refs,
            'todas_ok'   => !in_array(false, array_map(static fn ($r) => !$r['obrigatoria'] || $r['valida'], $refs), true),
        ];
    }
}
