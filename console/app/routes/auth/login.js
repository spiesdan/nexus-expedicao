/* Modificado/adicionado pela Expedição Nexus em 2026-12-30 (ver MODIFICATIONS.md). */
import Route from '@ember/routing/route';
import { inject as service } from '@ember/service';
import { action } from '@ember/object';
import removeBootLoader from '../../utils/remove-boot-loader';

export default class AuthLoginRoute extends Route {
    @service session;
    @service universe;
    @service router;

    @action activate() {
        removeBootLoader();
    }

    async beforeModel(transition) {
        // P3.0: onboarding/install/social desligados; a entrada de tenant sera
        // substituida pelo bootstrap SSO/BFF do Nexus em P3.1.
        this.session.prohibitAuthentication('console');
        return this.universe.virtualRouteRedirect(transition, 'auth:login', 'virtual', { restoreQueryParams: true });
    }
}
