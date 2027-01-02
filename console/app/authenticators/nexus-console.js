/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (P3.1b — adapter SSO do console ao BFF Nexus — ver MODIFICATIONS.md). */
import Base from 'ember-simple-auth/authenticators/base';
import { ErroSsoConsole, buscarContexto, dadosDaSessao, redirecionarLoginNexus, sairConsole } from '../utils/nexus-sso';

/**
 * P3.1b — autenticador Ember Simple Auth do console Nexus.
 *
 * Não há login próprio: `authenticate()`/`restore()` buscam o contexto
 * same-origin no BFF (cookie HttpOnly `nexus_session`, `credentials: 'include'`).
 * 200 válido → sessão Ember restaurada com dados sem token; 401 → redireciona
 * ao login do Nexus (`/login?next=`) e rejeita. O POST de login do console
 * (`auth/login`) não existe mais.
 */
export default class NexusConsoleAuthenticator extends Base {
    authenticate() {
        return this.#restaurarSessaoNexus();
    }

    restore() {
        return this.#restaurarSessaoNexus();
    }

    async #restaurarSessaoNexus() {
        const resultado = await buscarContexto();
        if (resultado.ok) {
            return dadosDaSessao(resultado.contexto);
        }
        if (resultado.status === 401) {
            redirecionarLoginNexus();
            throw new ErroSsoConsole(401, 'sessao_ausente', { redirecionandoLogin: true });
        }
        throw new ErroSsoConsole(resultado.status, resultado.code);
    }

    async invalidate(data) {
        try {
            await sairConsole({ csrfToken: data?.csrf_token });
        } catch {
            // A sessão local (memória) é sempre limpa pelo Ember Simple Auth.
        }
    }
}
