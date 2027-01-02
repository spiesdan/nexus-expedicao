/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (P3.2 idioma + P3.1b SSO do console — ver MODIFICATIONS.md). */
import Base from '@fleetbase/ember-core/services/current-user';
import { contextoDaSessao } from '../utils/nexus-sso';

/**
 * P3.2 — o console Nexus opera em PT-BR. O serviço base chama `intl.setLocale(user.locale)`
 * ao carregar o usuário e ao consultar `users/locale`; um valor legado `en-US` tornaria o
 * catálogo en-US (com nomes do fornecedor) o idioma primário. Aqui a sessão sempre fixa
 * pt-BR, sem tocar no serviço intl (que mantém en-us apenas como fallback interno).
 *
 * P3.1b — com a sessão SSO do BFF Nexus, o usuário/organização/papel vêm do contexto
 * mínimo de `GET /api/v1/expedicao/console/context` (sem `users/me`, `auth/organizations`
 * nem lookup externo de IP). Esse contexto não traz e-mail, telefone nem `company_uuid`;
 * o que o shell precisa (`id`, `name`, `company_name`, `role_name`) é hidratado daqui.
 */
export default class CurrentUserService extends Base {
    setLocale(/* locale */) {
        return super.setLocale('pt-BR');
    }

    load() {
        const usuario = this.#aplicarSessaoSso();
        if (usuario) return Promise.resolve(usuario);
        return super.load(...arguments);
    }

    promiseUser(options = {}) {
        const usuario = this.#aplicarSessaoSso();
        if (usuario) {
            if (typeof options?.onUserResolved === 'function') {
                options.onUserResolved(usuario);
            }
            return Promise.resolve(usuario);
        }
        return super.promiseUser(...arguments);
    }

    #aplicarSessaoSso() {
        if (!this.session?.isAuthenticated) return null;
        const contexto = contextoDaSessao(this.session?.data?.authenticated);
        if (!contexto) return null;

        const { usuario, organizacao, papel } = contexto;
        const registro = {
            id: usuario.id,
            uuid: usuario.id,
            name: usuario.nome || '',
            company_uuid: null,
            company_name: organizacao?.nome || null,
            role_name: papel || null,
            role: null,
            is_admin: false,
            locale: 'pt-BR',
        };

        this.user = registro;
        this.userSnapshot = { ...registro };
        this.permissions = [];
        this.organizations = [];
        this.company = { id: organizacao?.id_publico || null, name: organizacao?.nome || null };
        this.locale = 'pt-BR';
        this.localeReady = Promise.resolve('pt-BR');
        return registro;
    }
}
