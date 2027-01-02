import Route from '@ember/routing/route';
import { inject as service } from '@ember/service';
import { action } from '@ember/object';
import isElectron from '@fleetbase/ember-core/utils/is-electron';
import pathToRoute from '@fleetbase/ember-core/utils/path-to-route';
import { isServerUnreachable } from '@fleetbase/ember-core/services/session';
import removeBootLoader, { keepBootLoader } from '../utils/remove-boot-loader';
import bootReport from '../utils/boot-report';
import { decisaoRotaConsole } from '../utils/nexus-console-escopo';

/** How long the start screen waits before it loads the page again when the server cannot be reached, in ms. */
export const RESTART_DELAY = 10000;

export default class ApplicationRoute extends Route {
    @service('universe/hook-service') hookService;
    @service('universe/extension-manager') extensionManager;
    @service session;
    @service theme;
    @service urlSearchParams;
    @service modalsManager;
    @service intl;
    @service currentUser;
    @service router;
    @service installation;

    /**
     * Handle the transition into the application.
     *
     * @memberof ApplicationRoute
     */
    @action willTransition(transition) {
        // Escopo do console (módulos Nexus + flags): Pedidos, Cargas (quando
        // liberadas), Turnos e horas, Configurações › Expedição/Operação ao
        // vivo/Análises, tela restrita e login seguem; a raiz vai para Pedidos
        // e o resto (stock/virtuais/Account/Configurações stock) cai na restrita.
        if (!this.aplicarGuardaConsole(transition)) return;
        this.hookService.execute('application:will-transition', this.session, this.router, transition);
    }

    /**
     * Decide a transição pelo allowlist de rotas do console. Aborta e substitui
     * a rota quando a tela não tem BFF same-origin (ou Cargas fora da janela).
     *
     * @param {Transition} transition
     * @returns {Boolean} true quando a transição pode seguir
     */
    aplicarGuardaConsole(transition) {
        const decisao = decisaoRotaConsole(transition?.targetName);
        if (decisao.acao === 'permitir') return true;
        try {
            transition?.abort?.();
        } catch {
            // transição já finalizada
        }
        this.router.replaceWith(decisao.para);
        return false;
    }

    /**
     * On application route activation
     *
     * @memberof ApplicationRoute
     * @void
     */
    @action activate() {
        this.initializeTheme();
        this.initializeLocale();
    }

    /**
     * The application loading event.
     * Here will just run extension hooks.
     *
     * @memberof ApplicationRoute
     */
    @action loading(transition) {
        this.hookService.execute('application:loading', this.session, this.router, transition);

        // Bubble so Ember's default handler can enter a route's `loading` substate; without
        // this no extension's loading template ever renders.
        return true;
    }

    /**
     * Handle application-level route errors.
     *
     * @param {Error|Object} error
     * @return {boolean}
     * @memberof ApplicationRoute
     */
    @action error(error) {
        if (this.installation.handleError(error)) {
            return false;
        }

        // Before the first page there is nothing to show an error on: the start screen says it,
        // at the step it had reached. Later the page shows its own.
        if (!keepBootLoader()) {
            return true;
        }
        if (isServerUnreachable(error)) {
            bootReport(null, { offline: true, retryIn: RESTART_DELAY, reload: true });
        } else {
            bootReport(null, { state: 'failed' });
        }

        return true;
    }

    /**
     * Sets up session and handles redirects
     *
     * @param {Transition} transition
     * @return {Transition}
     * @memberof ApplicationRoute
     */
    async beforeModel(transition) {
        await this.session.setup();
        if (!(await this.garantirSessaoNexus(transition))) return;
        await this.extensionManager.waitForBoot();

        this.hookService.execute('application:before-model', this.session, this.router, transition);

        // Entrada direta (documento novo) numa rota stock também é desviada.
        if (!this.aplicarGuardaConsole(transition)) return;

        const shift = this.urlSearchParams.get('shift');
        if (this.session.isAuthenticated && shift) {
            return this.router.transitionTo(pathToRoute(shift));
        }
    }

    /**
     * P3.1b — no boot, restaura a sessão Ember pelo contexto same-origin do
     * BFF Nexus (`authenticator:nexus-console`, cookie HttpOnly, sem token em
     * storage). 401 já disparou o redirecionamento ao login do Nexus: aborta
     * esta transição e deixa o browser navegar. Falha de rede/5xx sobe para o
     * `error` do application route (tela de boot), sem virar sessão anônima.
     *
     * @param {Transition} transition
     * @returns {Promise<Boolean>} false quando o redirecionamento ao login já começou
     * @memberof ApplicationRoute
     */
    async garantirSessaoNexus(transition) {
        if (this.session.isAuthenticated) return true;
        try {
            await this.session.entrarPeloSsoNexus();
            return true;
        } catch (error) {
            if (error && error.redirecionandoLogin) {
                transition?.abort?.();
                return false;
            }
            throw error;
        }
    }

    /**
     * Remove boot loader if not authenticated.
     *
     * @memberof ApplicationRoute
     */
    afterModel() {
        if (!this.session.isAuthenticated) {
            removeBootLoader({ opened: new Promise((resolve) => this.router.one('routeDidChange', resolve)) });
        }
    }

    /**
     * Initializes the application's theme settings, applying necessary class names and default theme configurations.
     *
     * This method prepares the theme by setting up an array of class names that should be applied to the
     * application's body element. If the application is running inside an Electron environment, it adds the
     * `'is-electron'` class to the array. It then calls the `initialize` method of the `theme` service.
     */
    initializeTheme() {
        const bodyClassNames = [];

        if (isElectron()) {
            bodyClassNames.pushObject(['is-electron']);
        }

        this.theme.initialize({ bodyClassNames });
    }

    /**
     * Initializes the application's locale settings based on the current user's preferences.
     *
     * This method retrieves the user's preferred locale using the `getOption` method from the `currentUser` service.
     * P3.2 — if no locale is set by the user, it defaults to `'pt-BR'` (catálogo empacotado no
     * build; en-us fica só como fallback interno do intl). It then sets the application's locale
     * by calling the `setLocale` method of the `intl` service with the retrieved locale.
     */
    initializeLocale() {
        // P3.2 — o console opera em PT-BR: ignora preferência legada (ex.: en-US, que traz
        // nomes do fornecedor fora da atribuição legal).
        this.intl.setLocale(['pt-BR']);
    }
}
