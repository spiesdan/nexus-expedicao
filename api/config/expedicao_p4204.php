<?php

// Adicionado pela Expedição Nexus em 2027-01-01 (P4.2-04 — turnos/horas).
// Contrato p4204-v1: defaults seguros, HMAC interno fail-closed, segredos com
// separação de domínio (C-05), rate limit com segredo dedicado, flag
// p4_2_04_turnos=false (P4.2-09) -> 404 modulo_desativado. Sem dado real.

return [
    'versao_contrato' => 'p4204-v1',

    // Fuso da ORGANIZAÇÃO (fallback quando P4.2-09 não tem override
    // `expedicao.fuso_horario`). O console nunca aceita `timezone`.
    'fuso_horario_default' => (string) env('EXPEDICAO_P4204_FUSO_HORARIO', 'America/Sao_Paulo'),

    'bff' => [
        'secret'           => (string) env('EXPEDICAO_P4204_BFF_SECRET', ''),
        'secret_previous'  => (string) env('EXPEDICAO_P4204_BFF_SECRET_PREVIOUS', ''),
        'max_skew_seconds' => (int) env('EXPEDICAO_P4204_BFF_MAX_SKEW_SECONDS', 60),
        'nonce_ttl_s'      => (int) env('EXPEDICAO_P4204_BFF_NONCE_TTL_S', 180),
    ],

    'rate' => [
        'secret'            => (string) env('EXPEDICAO_P4204_RATE_SECRET', ''),
        'window'            => 60,
        'leitura_por_chave' => 240,
        'leitura_por_org'   => 600,
        'escrita_por_chave' => 60,
        'escrita_por_org'   => 120,
    ],

    'max_body_bytes'           => 16384,
    'auditoria_limite_max'     => 200,
    'idempotencia_ttl_s'       => 604800,
    'idempotencia_corpo_max_b' => 65536,
    'limite_max'               => 200,
    'limite_default'           => 50,
    'janela_default_dias'      => 7,
    'janela_max_dias'          => 62,
    'ausencia_max_dias'        => 60,
    'turno_duracao_max_h'      => 24,
    'intervalo_planejado_max_min' => 240,
    'titulo_max'               => 120,
    'notas_max'                => 500,
    'motivo_max'               => 200,
];
