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
                        return response()->json(
                            [
                                'status' => 'ok',
                                'time' => microtime(true) - $request->attributes->get('request_start_time')
                            ]
                        );
                    }
                );

                // Modificado pela Expedição Nexus em 2026-12-26: oferta de fonte AGPL (Z3), pública e sem login.
                Route::get('/source', fn () => \App\Support\SourceOffer::html());
                Route::get('/licenses', fn () => \App\Support\SourceOffer::html());
                Route::get('/source.json', fn () => \App\Support\SourceOffer::json());
                Route::get('/source/license', fn () => \App\Support\SourceOffer::file('license'));
                Route::get('/source/notice', fn () => \App\Support\SourceOffer::file('notice'));
                Route::get('/source/third-party', fn () => \App\Support\SourceOffer::file('third-party'));
                Route::get('/legal/privacy', fn () => response('Política de privacidade de exemplo — staging sintético. Configure LEGAL_PRIVACY_URL na instância real.', 200, ['Content-Type' => 'text/plain; charset=utf-8', 'Cache-Control' => 'no-store']));
                Route::get('/legal/terms', fn () => response('Termos de uso de exemplo — staging sintético. Configure LEGAL_TERMS_URL na instância real.', 200, ['Content-Type' => 'text/plain; charset=utf-8', 'Cache-Control' => 'no-store']));
            }
        );
    }
}
