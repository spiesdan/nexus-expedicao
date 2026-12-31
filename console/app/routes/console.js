import Route from '@ember/routing/route';
import { inject as service } from '@ember/service';
import { action } from '@ember/object';
import removeBootLoader from '../utils/remove-boot-loader';
import bootReport from '../utils/boot-report';
import unavailableModules from '../utils/unavailable-modules';
import '@fleetbase/leaflet-routing-machine';

export default class ConsoleRoute extends Route {
    @service('universe/hook-service') hookService;
    @service('universe/extension-manager') extensionManager;
    @service store;
    @service session;
    @service router;
    @service currentUser;
    @service intl;
    @service oauthAuthorization;
    @service consoleLayout;
    @service installation;
    @service notifications;

    /**
     * Require authentication to access all `console` routes.
     *
     * @param {Transition} transition
     * @return {Promise}
     * @memberof ConsoleRoute
     */
    async beforeModel(transition) {
        this.consoleLayout.syncShell();

        await this.session.requireAuthentication(transition, 'auth.login');

        this.hookService.execute('console:before-model', this.session, this.router, transition);

        if (this.session.isAuthenticated) {
            bootReport('account');

            // P3.2: `brand` 1 é resolvido pelo adaptador em GET /api/v1/expedicao/console/context
            // (sub-objeto `marca` do contrato P3.1); não depende do usuário e carrega junto.
            this.#brandRequest = this.store.findRecord('brand', 1);
            this.#brandRequest.catch(() => {
                // Reported by model(), if it is still wanted then.
            });

            return this.session.promiseCurrentUser(transition);
        }
    }

    /**
     * Register after model hook.
     *
     * @param {DS.Model} model
     * @param {Transition} transition
     * @memberof ConsoleRoute
     */
    async afterModel(model, transition) {
        this.hookService.execute('console:after-model', this.session, this.router, model, transition);
        removeBootLoader({ settled: transition.promise });

        this.#sayUnavailable();

        this.consoleLayout.forgetClassic();

        // The user is loaded: the taskbar can bring back its workspaces and tabs.
        this.consoleLayout.restoreWorkspace();

        // An app's "Continue with Fleetbase" request was waiting for the user to sign in (or sign
        // up). Unless a hook already sent them elsewhere (e.g. to finish onboarding), go back to it.
        // A split pane leaves that to the main page.
        if (!transition.isAborted && !this.consoleLayout.isSplitPane) {
            this.oauthAuthorization.resume();
        }
    }

    /**
     * Route did complete transition.
     *
     * @memberof ConsoleRoute
     */
    @action didTransition() {
        this.hookService.execute('console:did-transition', this.session, this.router);
    }

    /**
     * Get the branding settings.
     *
     * @return {BrandModel}
     * @memberof ConsoleRoute
     */
    async model() {
        const request = this.#brandRequest ?? this.store.findRecord('brand', 1);
        this.#brandRequest = null;
        bootReport('workspace');

        try {
            return await request;
        } catch (error) {
            // P3.2: sem marca do contexto (401/erro/rede), o shell cai em "Expedição" (nunca no fornecedor).
            if (this.installation.isNotConfiguredError(error)) {
                throw error;
            }
            console.error('[console] Branding did not load:', error);
            return null;
        }
    }

    /** Says once per browser session which modules the console started without. */
    #sayUnavailable() {
        const names = unavailableModules(this.extensionManager, { isAdmin: this.currentUser.isAdmin });
        if (names.length > 0) {
            this.notifications.warning(this.intl.t('boot.unavailable', { names: names.join(', ') }), { autoClear: true, clearDuration: 12000 });
        }
    }

    /** The branding request `beforeModel` started, until `model()` takes it. */
    #brandRequest = null;
}
