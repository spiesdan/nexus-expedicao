/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P3.2, ver MODIFICATIONS.md). */
import Base from '@fleetbase/ember-core/services/current-user';

/**
 * P3.2 — o console Nexus opera em PT-BR. O serviço base chama `intl.setLocale(user.locale)`
 * ao carregar o usuário e ao consultar `users/locale`; um valor legado `en-US` tornaria o
 * catálogo en-US (com nomes do fornecedor) o idioma primário. Aqui a sessão sempre fixa
 * pt-BR, sem tocar no serviço intl (que mantém en-us apenas como fallback interno).
 */
export default class CurrentUserService extends Base {
    setLocale(/* locale */) {
        return super.setLocale('pt-BR');
    }
}
