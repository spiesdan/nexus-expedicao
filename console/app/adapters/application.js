/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (P3.1b — adapter SSO do console ao BFF Nexus — ver MODIFICATIONS.md). */
import Base from '@fleetbase/ember-core/adapters/application';
import { tokenCsrfDaSessao } from '../utils/nexus-sso';

/**
 * P3.1b — adapter Ember Data do console sobre o BFF same-origin.
 *
 * Herda host/namespace (`API_NAMESPACE=api/v1/expedicao/console`) e
 * `credentials = 'include'` do upstream, mas não lê sessão em localStorage
 * (`ember_simple_auth-session`), não monta `Authorization: Bearer` e anexa o
 * `X-CSRF-Token` da sessão SSO (memória) em toda requisição.
 */
export default class ApplicationAdapter extends Base {
    setupHeaders() {
        const headers = { 'Content-Type': 'application/json' };
        const csrfToken = tokenCsrfDaSessao(this.session?.data?.authenticated);
        if (csrfToken) {
            headers['X-CSRF-Token'] = csrfToken;
        }
        this.headers = headers;
        return headers;
    }
}
