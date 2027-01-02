/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (P3.1b — adapter SSO do console ao BFF Nexus — ver MODIFICATIONS.md). */
import Base from '@fleetbase/ember-core/services/fetch';
import { tokenCsrfDaSessao } from '../utils/nexus-sso';

/**
 * P3.1b — o `fetch` do console fala com o BFF pela sessão cookie same-origin
 * (o upstream já usa `credentials: 'include'`). Aqui:
 *  - nunca envia `Authorization: Bearer` (o contexto SSO não tem token e a
 *    porta do console rejeita Bearer com 403);
 *  - anexa o `X-CSRF-Token` da própria sessão (memória) quando há contexto SSO.
 */
export default class FetchService extends Base {
    getHeaders() {
        const headers = super.getHeaders();
        delete headers['Authorization'];
        const csrfToken = tokenCsrfDaSessao(this.session?.data?.authenticated);
        if (csrfToken) {
            headers['X-CSRF-Token'] = csrfToken;
        }
        return headers;
    }
}
