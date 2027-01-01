<?php

// Adicionado pela Expedição Nexus em 2026-12-31 (P4.2-08 — rastreio/portal).
// Defaults seguros: módulo desligado pela flag p4_2_08_rastreio (P4.2-09,
// default false), provas públicas desligadas, origem pública exigida em https.
// Contrato em docs/EXPEDICAO-P4-2-08-RASTREIO-PORTAL.md. Sem dado real.

return [
    'versao_contrato' => 'p4208-v1',

    'max_body_bytes'          => 16384,
    'public_max_body_bytes'   => 4096,
    'auditoria_limite_max'    => 200,

    // URL base pública emitida nos links (https, sem userinfo/query/fragmento).
    'origem_publica' => (string) env('EXPEDICAO_P4208_ORIGEM_PUBLICA', ''),

    // L4/L6: provas (foto/assinatura) desligadas por padrão até parecer DPO.
    'provas_publicas' => filter_var(env('EXPEDICAO_P4208_PROVAS_PUBLICAS', false), FILTER_VALIDATE_BOOLEAN),

    // Autenticação das rotas internas BFF->zona (HMAC-SHA256 fail-closed,
    // adendo Segurança a82a07b3): header X-Expedicao-P4208:
    // t=<unix>,n=<nonce>,v1=<hex>; canonical
    // POST\n<caminho>\n<sha256(corpo)>\n<t>\n<nonce>. Secret >= 32 chars;
    // _PREVIOUS opcional para rotação; skew padrão 60 s; nonce anti-replay via
    // cache compartilhado (SET NX). Ausente/inválido => 503 fail-closed.
    'bff' => [
        'secret'           => (string) env('EXPEDICAO_P4208_BFF_SECRET', ''),
        'secret_previous'  => (string) env('EXPEDICAO_P4208_BFF_SECRET_PREVIOUS', ''),
        'max_skew_seconds' => (int) env('EXPEDICAO_P4208_BFF_MAX_SKEW_SECONDS', 60),
    ],

    // C-04 / adendo §2: segredo dedicado do BFF para ip_hmac =
    // HMAC-SHA256(secret, ip_normalizado); _PREVIOUS e ip_key_id para rotação.
    // A zona recebe apenas ip_hmac (nunca IP cru) e ignora XFF/X-Real-IP.
    'ip_hmac' => [
        'secret'          => (string) env('EXPEDICAO_P4208_IP_HMAC_SECRET', ''),
        'secret_previous' => (string) env('EXPEDICAO_P4208_IP_HMAC_SECRET_PREVIOUS', ''),
        'key_id'          => (string) env('EXPEDICAO_P4208_IP_KEY_ID', ''),
    ],

    // Marca/white-label (C-05): logo só relativo/same-origin da origem pública
    // ou host explicitamente allowlisted aqui (lista separada por vírgula).
    'marca' => [
        'logo_hosts' => array_values(array_filter(array_map(
            static fn ($h) => strtolower(trim((string) $h)),
            explode(',', (string) env('EXPEDICAO_P4208_LOGO_HOSTS', ''))
        ), static fn ($h) => $h !== '')),
    ],

    // Status FleetOps considerados "em rota" (posição só em rota).
    'status_em_rota' => array_values(array_filter(array_map(
        static fn ($s) => trim($s),
        explode(',', (string) env('EXPEDICAO_P4208_STATUS_EM_ROTA', 'dispatched,started'))
    ))),

    'link' => [
        'validade_min_min'       => 15,
        'validade_max_min'       => 10080,
        'validade_default_min'   => 1440,
        'max_ativos_por_pedido'  => 3,
        'max_ativos_por_org'     => 500,
        'pin_digitos'            => 6,
        'comprovante_pin_ttl_s'  => 600,
        'pin_tentativas_max'     => 10,
        'pin_tentativas_janela_s' => 900,
    ],

    'live' => [
        'janela_default_s' => 900,
        'janela_max_s'     => 86400,
        'limite_default'   => 50,
        'limite_max'       => 200,
        'desatualizada_s'  => 300,
        'limite_pos_default' => 200,
        'limite_pos_max'     => 500,
    ],

    'rate' => [
        // C-04: chaves de bucket são HMAC-SHA256 com este segredo dedicado
        // (>= 32 chars); fallback para expedicao_p4208.bff.secret e depois
        // app.key. Bucket de IP usa o segredo dedicado ip_hmac.secret.
        'secret' => (string) env('EXPEDICAO_P4208_RATE_SECRET', ''),
        // Console: por API key (hash da credencial da sessão) e por org.
        'console' => [
            'window'             => 60,
            'leitura_por_chave'  => 240,
            'leitura_por_org'    => 600,
            'criacao_por_chave'  => 10,
            'criacao_por_org_h'  => 30,
            'revogacao_por_chave'=> 60,
        ],
        // Público (2a camada na zona; 1a camada é do BFF).
        'publico' => [
            'window'              => 60,
            'token'               => 60,
            'numero'              => 30,
            'ip'                  => 120,
            'global'              => 5000,
            'pin_por_link'        => 10,
            'pin_janela_s'        => 900,
        ],
    ],
];
