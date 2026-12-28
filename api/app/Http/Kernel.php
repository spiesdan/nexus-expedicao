<?php

namespace App\Http;

use Illuminate\Foundation\Http\Kernel as HttpKernel;

class Kernel extends HttpKernel
{
    /**
     * The application's global HTTP middleware stack.
     *
     * These middleware are run during every request to your application.
     *
     * @var array<int, class-string|string>
     */
    protected $middleware = [
        // \App\Http\Middleware\TrustHosts::class,
        \App\Http\Middleware\TrustProxies::class,
        \Illuminate\Http\Middleware\HandleCors::class,
        \App\Http\Middleware\PreventRequestsDuringMaintenance::class,
        \Illuminate\Foundation\Http\Middleware\ValidatePostSize::class,
        \App\Http\Middleware\TrimStrings::class,
        \Illuminate\Foundation\Http\Middleware\ConvertEmptyStringsToNull::class,
        // Modificado pela Expedição Nexus em 2026-12-27: gate fail-closed C-08 nas
        // rotas de publicação/despacho/transição (config/expedicao.php).
        \App\Http\Middleware\EnforcePublicationGate::class,
        // C-06: onboarding/join/request-code bloqueados fail-closed (404) na API
        // interna; o ingress já nega o resto. Ver config/expedicao.php.
        \App\Http\Middleware\BlockDisabledOnboarding::class,
        // A-03b: guarda dos tokens curtos SSO Nexus (ability nexus-sso) em
        // qualquer rota; só /v1/** com escopo Nexus. Ver MODIFICATIONS.md.
        \App\Http\Middleware\RestrictNexusSsoToken::class,
        // ADV-GATE-09: PATCH/PUT /v1/orders/{id} não aceita campos de
        // gate/versão/status fora do fluxo POST publish/dispatch (C-08).
        \App\Http\Middleware\BlockUnsafeOrderUpdate::class,
        // ADV-WH-07: /v1/webhook-endpoints fechado para API key de tenant.
        \App\Http\Middleware\BlockTenantWebhookEndpoints::class,
        // Uniformidade: /v1/* não devolve Set-Cookie de sessão rotativo.
        \App\Http\Middleware\StripApiSessionCookie::class,
        // ADV-API-20: sort de GET /v1/orders validado (422 em vez de 500).
        \App\Http\Middleware\ValidateOrderListSort::class,
    ];

    /**
     * The application's route middleware groups.
     *
     * @var array<string, array<int, class-string|string>>
     */
    protected $middlewareGroups = [
        'web' => [
            \App\Http\Middleware\EncryptCookies::class,
            \Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse::class,
            \Illuminate\Session\Middleware\StartSession::class,
            // \Illuminate\Session\Middleware\AuthenticateSession::class,
            \Illuminate\View\Middleware\ShareErrorsFromSession::class,
            \App\Http\Middleware\VerifyCsrfToken::class,
            \Illuminate\Routing\Middleware\SubstituteBindings::class,
        ],

        'api' => [
            \Illuminate\Routing\Middleware\SubstituteBindings::class,
        ],
    ];

    /**
     * The application's route middleware.
     *
     * These middleware may be assigned to groups or used individually.
     *
     * @var array<string, class-string|string>
     */
    protected $routeMiddleware = [
        'auth' => \App\Http\Middleware\Authenticate::class,
        'auth.basic' => \Illuminate\Auth\Middleware\AuthenticateWithBasicAuth::class,
        'cache.headers' => \Illuminate\Http\Middleware\SetCacheHeaders::class,
        'can' => \Illuminate\Auth\Middleware\Authorize::class,
        'guest' => \App\Http\Middleware\RedirectIfAuthenticated::class,
        'password.confirm' => \Illuminate\Auth\Middleware\RequirePassword::class,
        'signed' => \Illuminate\Routing\Middleware\ValidateSignature::class,
        'throttle' => \Illuminate\Routing\Middleware\ThrottleRequests::class,
        'verified' => \Illuminate\Auth\Middleware\EnsureEmailIsVerified::class,
    ];
}
