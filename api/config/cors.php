<?php

// Modificado pela Expedição Nexus em 2026-12-27 (ver MODIFICATIONS.md):
// CORS restrito à origem do BFF da Expedição (C-10/F-Z6c). Sem
// EXPEDICAO_BFF_ORIGINS não há origem cross-origin permitida (fail-closed).
// O console Ember não é servido pela zona; localhost:4200 e CONSOLE_HOST/
// FRONTEND_HOSTS deixam de existir.

$bffOrigins = array_values(array_filter(array_map(
    static fn ($origin) => rtrim(trim((string) $origin), '/'),
    explode(',', (string) env('EXPEDICAO_BFF_ORIGINS', ''))
), static fn ($origin) => $origin !== '' && $origin !== '*'));

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS)
    |--------------------------------------------------------------------------
    |
    | Somente a origem explícita do BFF (EXPEDICAO_BFF_ORIGINS, lista separada
    | por vírgula, ex.: https://expedicao-bff.interno) recebe CORS. Credenciais
    | só são habilitadas quando há ao menos uma origem configurada.
    |
    */

    // P4.2-08 / C-01: /int/v1/* é interno (BFF->zona, HMAC) e NÃO recebe CORS;
    // o edge/proxy deve negar /int/v1/* vindo de fora.
    'paths' => ['v1/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    'allowed_origins' => $bffOrigins,

    'allowed_origins_patterns' => [],

    'allowed_headers' => [
        'Accept',
        'Authorization',
        'Content-Type',
        'Origin',
        'X-Requested-With',
        'X-CSRF-TOKEN',
        'X-XSRF-TOKEN',
        'X-Expedicao-Gate',
    ],

    'exposed_headers' => ['content-disposition'],

    'max_age' => 600,

    'supports_credentials' => $bffOrigins !== [],

];
