<?php

// Modificado pela Expedição Nexus em 2026-12-26 (ver MODIFICATIONS.md):
// defaults seguros C-01/C-02/C-03/C-05/C-06/C-09/C-10 (sem URLs/serviços Fleetbase).

/**
 * -------------------------------------------
 * Fleetbase Core API Configuration
 * -------------------------------------------.
 */

return [
    'api' => [
        'version' => 'v1',
        'routing' => [
            'prefix'          => env('API_PREFIX'),
            'internal_prefix' => env('INTERNAL_API_PREFIX', 'int'),
        ],
    ],
    'console' => [
        'path'      => env('CONSOLE_PATH', '/fleetbase/console'),
        'host'      => env('CONSOLE_HOST', 'localhost'),
        'subdomain' => env('CONSOLE_SUBDOMAIN'),
        // Corrigido pela Expedição Nexus em 2026-12-27: não chamar app() durante
        // o carregamento de config (LoadConfiguration ainda não fixou o ambiente).
        'secure'    => env('CONSOLE_SECURE', !in_array(env('APP_ENV', 'production'), ['development', 'local'], true)),
    ],
    'services' => [
        'ipinfo' => [
            'api_key' => env('IPINFO_API_KEY'),
        ],
    ],
    'connection' => [
        'db'      => env('DB_CONNECTION', 'mysql'),
        'sandbox' => env('SANDBOX_DB_CONNECTION', 'sandbox'),
    ],
    'branding' => [
        'logo_url' => env('BRANDING_LOGO_URL', null),
        'icon_url' => env('BRANDING_ICON_URL', null),
    ],
    // FLEETBASE_VERSION as the build stamped it. The home response (`GET /`)
    // reports the running version from UpdateChecker::reportedVersion() instead:
    // this, else the console's package version (see `updates` below), and only
    // then this default.
    'version' => env('APP_VERSION', env('FLEETBASE_VERSION', '0.0.0-dev')),

    /*
     |--------------------------------------------------------------------------
     | Update Check
     |--------------------------------------------------------------------------
     |
     | Once a day the release manifest is read (Support\UpdateChecker) so that a
     | system administrator is told when a newer release exists, or when the
     | running one is unsupported or missing a security fix. Nothing about the
     | install is sent and nothing is ever blocked. UPDATE_CHECK_ENABLED=false
     | turns it off. The running version is FLEETBASE_VERSION when the build
     | stamped one, else the version in `version_file` (a source install).
     */
    'updates' => [
        'enabled'         => env('UPDATE_CHECK_ENABLED', false),
        'manifest_url'    => env('UPDATE_MANIFEST_URL'),
        'current_version' => env('APP_VERSION', env('FLEETBASE_VERSION')),
        'version_file'    => env('APP_VERSION_FILE', base_path('.expedicao-version')),
    ],

    /*
     |--------------------------------------------------------------------------
     | Fleetbase Hosted Routing
     |--------------------------------------------------------------------------
     |
     | A free routing key at install time (Support\HostedRouting), with the
     | first admin's consent at onboarding or `php artisan routing:register`.
     | ROUTING_AUTO_REGISTER=false hides the onboarding choice and makes the
     | command refuse unless --force.
     */
    'hosted_routing' => [
        'auto_register'    => env('ROUTING_AUTO_REGISTER', false),
        'registration_url' => env('ROUTING_REGISTRATION_URL'),
        'api_host'         => env('ROUTING_API_HOST', 'http://valhalla:8002'),
        'domain'           => env('ROUTING_HOSTED_DOMAIN', ''),
        'timeout'          => env('ROUTING_REGISTRATION_TIMEOUT', 10),
    ],
    'instance_id' => env('EXPEDICAO_INSTANCE_ID') ?? (file_exists(base_path('.expedicao-id')) ? trim(file_get_contents(base_path('.expedicao-id'))) : null),

    /*
     |--------------------------------------------------------------------------
     | SMS Authentication Bypass Code
     |--------------------------------------------------------------------------
     |
     | This value allows a configurable bypass code for SMS-based authentication,
     | intended strictly for testing and development environments. It MUST be
     | left null (unset) in production. When null or empty, no bypass is
     | permitted and only the genuine Redis-stored OTP will be accepted.
     |
     | Environment variable: SMS_AUTH_BYPASS_CODE
     |
     */
    'sms_auth_bypass_code' => null,

    'user_cache' => [
        'enabled'     => env('USER_CACHE_ENABLED', true),
        'server_ttl'  => (int) env('USER_CACHE_SERVER_TTL', 900), // 15 minutes
        'browser_ttl' => (int) env('USER_CACHE_BROWSER_TTL', 300), // 5 minutes
    ],

    /*
     |--------------------------------------------------------------------------
     | Remote file downloads
     |--------------------------------------------------------------------------
     |
     | Fields such as a contact, driver or vehicle `photo` accept an image URL,
     | which the server downloads. Only images on public hosts are fetched:
     | private, local and cloud metadata addresses are always refused.
     |
     | allow_remote_urls  Set to false to refuse every URL (uploads, base64 and file
     |                    IDs still work). Env: FILE_RESOLVER_ALLOW_REMOTE_URLS
     | allowed_hosts      Comma-separated hosts (subdomains included) to restrict
     |                    downloads to; empty allows any public host.
     |                    Env: FILE_RESOLVER_ALLOWED_HOSTS
     | allowed_ports      Ports a URL may use. Env: FILE_RESOLVER_ALLOWED_PORTS
     | max_bytes          Largest file accepted. Env: FILE_RESOLVER_MAX_BYTES
     |
     */
    'file_resolver' => [
        'allow_remote_urls' => env('FILE_RESOLVER_ALLOW_REMOTE_URLS', false),
        'allowed_hosts'     => env('FILE_RESOLVER_ALLOWED_HOSTS', ''),
        'allowed_ports'     => env('FILE_RESOLVER_ALLOWED_PORTS', '80,443'),
        'max_bytes'         => (int) env('FILE_RESOLVER_MAX_BYTES', 10 * 1024 * 1024),
    ],

    'template_query_models'        => [],
    'template_global_query_models' => [],
];
