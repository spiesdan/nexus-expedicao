/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (P3.1b — SSO do console pelo BFF Nexus — ver MODIFICATIONS.md). */
import Route from '@ember/routing/route';
import { CONSOLE_ROOT_PATH, redirecionarLoginNexus } from '../../utils/nexus-sso';

/**
 * P3.1b — o console não tem mais tela de login própria.
 *
 * Qualquer entrada em `auth.login` (ex.: `requireAuthentication` de uma rota
 * do console sem sessão) sai do Ember e vai para o login do Nexus, com
 * `next` na raiz do console (nunca nesta rota, para não criar laço). Não há
 * form, controller nem POST `auth/login`.
 */
export default class AuthLoginRoute extends Route {
    beforeModel(transition) {
        transition?.abort?.();
        redirecionarLoginNexus({ destino: CONSOLE_ROOT_PATH });
    }
}
