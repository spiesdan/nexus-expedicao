/* Modificado/adicionado pela Expedição Nexus em 2026-12-30 (ver MODIFICATIONS.md). */
import Service, { inject as service } from '@ember/service';
import window from 'ember-window-mock';


/**
 * Logged, time-limited impersonation (core-api #359, `admin/impersonations`).
 * P3.0/P3.1: nenhum token de admin é persistido em localStorage; o estado fica
 * apenas em memória do serviço (rotas admin desligadas nesta fase).
 */
export default class AdminImpersonationService extends Service {
    @service session;
    @service fetch;
    @service router;

    #saved = null;

    get saved() {
        return this.#saved;
    }

    get isActive() {
        return Boolean(this.saved?.token);
    }

    /** Swaps the console's session to the impersonation token, keeping the admin's to return to. */
    async begin(token, { name, expiresAt } = {}) {
        const admin = this.session.data?.authenticated ?? {};
        this.#saved = { token: admin.token, name, expiresAt };
        await this.router.transitionTo('console');
        await this.session.session._setup('authenticator:fleetbase', { token, impersonator: admin.user ?? admin.token ?? 'admin' }, true);
        window.location.reload();
    }

    /** Ends the impersonation on the server (logged) and returns to the admin's own session. */
    async end() {
        const saved = this.saved;
        try {
            await this.fetch.delete('admin/impersonations/current');
        } finally {
            this.#saved = null;
            if (saved?.token) {
                await this.router.transitionTo('console');
                this.session.manuallyAuthenticate(saved.token);
            }
        }
    }
}
