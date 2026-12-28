<?php

// Adicionado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md).
// Defaults fail-closed da zona: L1 (identidade legal real), C-08 (gate de
// publicacao/despacho/transicao), C-09 (egress allowlist) e C-04 (uploads).

return [

    /*
    |--------------------------------------------------------------------------
    | L1 — identidade legal / modo sintetico
    |--------------------------------------------------------------------------
    | Instancias reais (EXPEDICAO_SYNTHETIC_STAGING=false) so sobem com
    | controlador, DPO e URLs de politica/termos reais. O compose de staging
    | sintetico liga EXPEDICAO_SYNTHETIC_STAGING=true explicitamente.
    */
    'synthetic_staging' => filter_var(env('EXPEDICAO_SYNTHETIC_STAGING', false), FILTER_VALIDATE_BOOLEAN),

    'legal' => [
        'controller_name' => (string) env('LEGAL_CONTROLLER_NAME', ''),
        'dpo_contact'     => (string) env('LEGAL_DPO_CONTACT', ''),
        'privacy_url'     => (string) env('LEGAL_PRIVACY_URL', ''),
        'terms_url'       => (string) env('LEGAL_TERMS_URL', ''),
    ],

    /*
    |--------------------------------------------------------------------------
    | C-08 — gate fail-closed de publicacao/despacho/transicao
    |--------------------------------------------------------------------------
    | Rotas de escrita que casam com protected_routes exigem o header
    | X-Expedicao-Gate assinado com HMAC-SHA256 por EXPEDICAO_GATE_SECRET
    | (>=32 chars; _PREVIOUS opcional para rotacao). Sem segredo valido o
    | bloqueio e 503; sem header/assinatura invalida/expirada, 403; decisao
    | "deny" do gate devolve 422 estruturado. Ver docs/GATE-C08.md.
    */
    'gate' => [
        'secret'          => (string) env('EXPEDICAO_GATE_SECRET', ''),
        'secret_previous' => (string) env('EXPEDICAO_GATE_SECRET_PREVIOUS', ''),
        'max_skew_seconds' => (int) env('EXPEDICAO_GATE_MAX_SKEW_SECONDS', 300),
        'protected_routes' => array_values(array_filter(array_map('trim', explode(',', (string) env(
            'EXPEDICAO_GATE_PROTECTED_ROUTES',
            implode(',', [
                'v1/fleet-ops/manifests/*',
                'v1/orders/*/dispatch',
                'int/v1/orders/*/dispatch',
            ])
        ))))),
    ],

    /*
    |--------------------------------------------------------------------------
    | C-09 — allowlist de egress do cliente HTTP (default-deny)
    |--------------------------------------------------------------------------
    | Hosts permitidos para chamadas HTTP de saida; o resto e recusado antes
    | de sair da rede. Dominios Fleetbase sao sempre negados. Defaults so
    | incluem nomes internos da rede do compose e loopback.
    */
    'egress' => [
        'enabled' => filter_var(env('EGRESS_ALLOWLIST_ENABLED', true), FILTER_VALIDATE_BOOLEAN),
        'allowlist' => array_values(array_filter(array_map('trim', explode(',', (string) env(
            'EGRESS_ALLOWLIST',
            'localhost,127.0.0.1,::1,application,database,cache,socket,valhalla,vroom,osrm'
        ))))),
        'deny_suffixes' => ['fleetbase.io', 'fleetbase.com'],
    ],

    /*
    |--------------------------------------------------------------------------
    | C-04 — politica de uploads (disco privado, MIME, limite, EXIF, expurgo)
    |--------------------------------------------------------------------------
    */
    'uploads' => [
        'disk_allowlist'  => ['local', 's3'],
        'mime_allowlist'  => ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
        'max_bytes'       => (int) env('EXPEDICAO_UPLOAD_MAX_BYTES', 8 * 1024 * 1024),
        'retention_days'  => (int) env('EXPEDICAO_UPLOAD_RETENTION_DAYS', 30),
        'directory'       => (string) env('EXPEDICAO_UPLOAD_DIRECTORY', 'expedicao-uploads'),
    ],

    /*
    |--------------------------------------------------------------------------
    | C-06 — onboarding/join/request-code desligados fail-closed na zona
    |--------------------------------------------------------------------------
    | O console nao e servido e o provisionamento fica no BFF/SSO (G2). Mesmo
    | chamadas diretas na API interna (rede internal) respondem 404 para
    | /int/v1/onboard/*, /v1/onboard/* e /v1/customers/request-code enquanto
    | EXPEDICAO_ONBOARDING_ENABLED=false (default). Ver docs/SECURITY-DEFAULTS.md.
    */
    'onboarding' => [
        'enabled' => filter_var(env('EXPEDICAO_ONBOARDING_ENABLED', false), FILTER_VALIDATE_BOOLEAN),
        'blocked_paths' => [
            'int/v1/onboard',
            'int/v1/onboard/*',
            'v1/onboard',
            'v1/onboard/*',
            'v1/customers/request-code',
            // C-02/C-06: registro/join self-service também fecham fail-closed na zona.
            'int/v1/auth/sign-up',
            'int/v1/auth/join-organization',
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | G2 — P3/P5/P6: fontes vivas e refs sinteticas da zona no staging
    |--------------------------------------------------------------------------
    | A zona nao aceita valor padrao inseguro: G2_CONTAGENS_FIXTURES e o unico
    | caminho das fixtures sinteticas (montadas read-only no staging) e, ausente
    | ou ilegivel, o comando expedicao:contagens-g2 falha fechado (rc=2). O
    | contrato do runner (G2_CONTAGENS_URL > G2_CONTAGENS_CMD > G2_CONTAGENS_ARQUIVO)
    | e externo ao app; a zona e consumida por G2_CONTAGENS_CMD via
    | scripts/staging/g2-contagens.sh. Nenhum valor de segredo/PII e exposto.
    */
    'g2' => [
        'fixtures_path' => (string) env('G2_CONTAGENS_FIXTURES', ''),
    ],

    /*
    |--------------------------------------------------------------------------
    | SSO A-03b — troca de asserção curta Nexus → token curto de usuário
    |--------------------------------------------------------------------------
    | POST /int/v1/expedicao/sso/exchange: rota interna (rede internal, só
    | chamada pelo BFF), sem segredo em repouso no código. Chaves públicas por
    | kid em JSON fechado { "<kid>": { "alg": "EdDSA"|"ES256", "public_key_pem":
    | "..." } }; EXPEDICAO_SSO_JWT_KID é o kid ativo (prontidão/rotação) e
    | histórico aceito é só o que estiver no mapa. Sem chave válida = 503
    | fail-closed. Token curto TTL 900..1800 s (default 1200 s). Na dúvida, o
    | endpoint recusa (401/503) e nunca emite token sem anti-replay em cache
    | compartilhado (Redis/Valkey no staging). Ver docs/EXPEDICAO-SSO-EXCHANGE.md.
    */
    'sso' => [
        'public_keys'    => (string) env('EXPEDICAO_SSO_JWT_PUBLIC_KEYS', ''),
        'active_kid'     => (string) env('EXPEDICAO_SSO_JWT_KID', 'v1'),
        'token_ttl'      => (int) env('EXPEDICAO_SSO_TOKEN_TTL', 1200),
        'max_body_bytes' => 16384,
        'rate'           => [
            'window'         => 60,
            'pre_ip'         => 120,
            'invalid'        => 60,
            'invalid_global' => 120,
            'valid'          => 120,
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Tracker de cliente — GET /v1/expedicao/orders/{id}/tracker
    |--------------------------------------------------------------------------
    | Leitura sanitizada escopada ao PAT Sanctum de Contact customer (decisão
    | TL 50fc1cbe; regra Segurança §2.1). Rate limit por hash do token + IP +
    | global; cache compartilhado necessário (sem cache = 503 fail-closed).
    */
    'tracker' => [
        'rate' => [
            'window'  => 60,
            'token'   => 240,
            'ip'      => 600,
            'global'  => 2000,
        ],
    ],

];
