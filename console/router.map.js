/* Modificado/adicionado pela Expedição Nexus em 2026-12-30 (ver MODIFICATIONS.md). */
import EmberRouter from '@ember/routing/router';
import config from '@fleetbase/console/config/environment';

export default class Router extends EmberRouter {
    location = config.locationType;
    rootURL = config.rootURL;
}

Router.map(function () {
    // P3.2 (segurança): sem install/onboard/invite/oauth/portal-login/
    // oauth-callback/admin/orgs/2FA/auth legado — mesma superfície do
    // console/app/router.js; o console Nexus não expõe admin/2FA/orgs.
    // A public page can carry more of its own path, e.g. /~/t/{company}/{tracking number}:
    // the `virtual` route still renders it, and the page reads the rest from the URL.
    this.route('virtual', { path: '/~/:slug' }, function () {
        this.route('path', { path: '/*path' });
    });
    this.route('auth', function () {
        this.route('login', { path: '/' });
    });
    this.route('console', { path: '/' }, function () {
        this.route('home', { path: '/' });
        this.route('notifications');
        // P4.3 Fase 1 (Pedidos comercial no console): lista e detalhe somente leitura.
        this.route('pedidos');
        this.route('pedido', { path: 'pedidos/:id' });
        this.route('cargas');
        this.route('carga', { path: 'cargas/:id' });
        // PR-C: tela "Use o console atual" para rotas stock sem BFF same-origin.
        this.route('uso-atual', { path: 'use-o-console-atual' });
        this.route('turnos-e-horas');
        this.route('account', function () {
            this.route('virtual', { path: '/:slug' });
            this.route('auth');
        });
        this.route('settings', function () {
            this.route('virtual', { path: '/:slug' });
            this.route('auth');
            this.route('notifications');
            this.route('expedicao');
            this.route('analises');
            this.route('operacao-ao-vivo');
        });
        this.route('virtual', { path: '/:slug' });
    });
    this.route('catch', { path: '/*' });
});
