<?php

namespace App\Providers;

use Illuminate\Foundation\Support\Providers\RouteServiceProvider as ServiceProvider;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

class RouteServiceProvider extends ServiceProvider
{
    /**
     * Where to send an already-authenticated request that hits a guest-only route.
     *
     * App\Http\Middleware\RedirectIfAuthenticated (the `guest` alias in
     * App\Http\Kernel) redirects to this constant. It was dropped when the stock
     * Laravel provider was replaced, so the alias would fatal with "Undefined
     * constant" the moment any route actually used it. No route does today,
     * which is why nothing caught it — the console is served separately, so the
     * only sensible in-app target is the API root.
     */
    public const HOME = '/';

    /**
     * Define your route model bindings, pattern filters, etc.
     *
     * @return void
     */
    public function boot()
    {
        $this->routes(
            function () {
                Route::get(
                    '/health',
                    function (Request $request) {
                        if (!\App\Support\LegalIdentity::bootAllowed()) {
                            return response()->json(
                                ['status' => 'unavailable', 'reason' => 'legal_identity_not_configured'],
                                503,
                                ['Cache-Control' => 'no-store']
                            );
                        }

                        return response()->json(
                            [
                                'status' => 'ok',
                                'time' => microtime(true) - $request->attributes->get('request_start_time')
                            ]
                        );
                    }
                );

                // Modificado pela Expedição Nexus em 2026-12-26/27: oferta de fonte AGPL (Z3),
                // pública e sem login, mas fail-closed (L1) sem identidade legal real fora do
                // staging sintético declarado. Ver docs/SOURCE-OFFER.md.
                $legalGuard = function (callable $handler) {
                    return function () use ($handler) {
                        if (!\App\Support\LegalIdentity::bootAllowed()) {
                            return response(
                                'Serviço indisponível: identidade legal (controlador/DPO/políticas) não configurada — L1 fail-closed.',
                                503,
                                ['Content-Type' => 'text/plain; charset=utf-8', 'Cache-Control' => 'no-store', 'X-Content-Type-Options' => 'nosniff']
                            );
                        }

                        return $handler();
                    };
                };

                Route::get('/source', $legalGuard(fn () => \App\Support\SourceOffer::html()));
                Route::get('/licenses', $legalGuard(fn () => \App\Support\SourceOffer::html()));
                Route::get('/source.json', $legalGuard(fn () => \App\Support\SourceOffer::json()));
                Route::get('/source/license', $legalGuard(fn () => \App\Support\SourceOffer::file('license')));
                Route::get('/source/notice', $legalGuard(fn () => \App\Support\SourceOffer::file('notice')));
                Route::get('/source/third-party', $legalGuard(fn () => \App\Support\SourceOffer::file('third-party')));
                Route::get('/legal/privacy', $legalGuard(function () {
                    if (\App\Support\LegalIdentity::syntheticStaging()) {
                        return response('Política de privacidade de exemplo — staging sintético. Configure LEGAL_PRIVACY_URL na instância real.', 200, ['Content-Type' => 'text/plain; charset=utf-8', 'Cache-Control' => 'no-store']);
                    }

                    return redirect()->away(\App\Support\LegalIdentity::data()['privacy_url']);
                }));
                Route::get('/legal/terms', $legalGuard(function () {
                    if (\App\Support\LegalIdentity::syntheticStaging()) {
                        return response('Termos de uso de exemplo — staging sintético. Configure LEGAL_TERMS_URL na instância real.', 200, ['Content-Type' => 'text/plain; charset=utf-8', 'Cache-Control' => 'no-store']);
                    }

                    return redirect()->away(\App\Support\LegalIdentity::data()['terms_url']);
                }));

                // Modificado pela Expedição Nexus em 2026-12-27: rotas G2 públicas /v1
                // que faltavam no head (10 do contrato + 3 requisitoRota). Vivem no app
                // porque os pacotes core-api/fleetops são submódulos upstream fixados
                // por commit em api/composer.lock. Ver MODIFICATIONS.md.
                require base_path('routes/expedicao-g2.php');

                // Modificado pela Expedição Nexus em 2026-12-28: SSO A-03b
                // (POST /int/v1/expedicao/sso/exchange) e tracker de cliente
                // (GET /v1/expedicao/orders/{id}/tracker). Ver MODIFICATIONS.md.
                require base_path('routes/expedicao-sso.php');

                // Modificado pela Expedição Nexus em 2026-12-31 (P4.2-09):
                // settings/flags por organização e relatórios sob demanda.
                require base_path('routes/expedicao-p4209.php');

                // Modificado pela Expedição Nexus em 2026-12-31 (P4.2-08):
                // rastreio/portal (Live Operations + tracking público interno).
                require base_path('routes/expedicao-p4208.php');

                // Modificado pela Expedição Nexus em 2027-01-01 (P4.2-04):
                // turnos/horas (24 rotas de console; flag p4_2_04_turnos).
                require base_path('routes/expedicao-p4204.php');
            }
        );
    }
}
