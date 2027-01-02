/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (P3.1b — adapter SSO do console ao BFF Nexus — ver MODIFICATIONS.md). */
import Base from '@fleetbase/ember-core/services/session';
import { NEXUS_CONSOLE_AUTHENTICATOR } from '../utils/nexus-sso';

/**
 * P3.1b — sessão Ember do console Nexus sobre o cookie same-origin do BFF.
 *
 * No boot o SSO autentica pelo `authenticator:nexus-console` antes de qualquer
 * guarda de rota. O `handleAuthentication` do console upstream força
 * `transitionTo('console')` e um loader; no boot SSO isso descartaria o
 * deep-link pedido (ex.: `/pedidos/:id`), então a transição inicial segue
 * intacta. Depois do boot (ex.: um `authenticate` avulso) vale o upstream.
 */
export default class SessionService extends Base {
    #ssoBoot = false;

    async entrarPeloSsoNexus() {
        this.#ssoBoot = true;
        try {
            await this.authenticate(NEXUS_CONSOLE_AUTHENTICATOR);
        } finally {
            this.#ssoBoot = false;
        }
    }

    handleAuthentication() {
        if (this.#ssoBoot) {
            return;
        }
        return super.handleAuthentication(...arguments);
    }
}
