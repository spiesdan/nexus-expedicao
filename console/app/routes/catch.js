/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (PR-C — rotas restritas; catch/404 cai na tela "Use o console atual"). */
import Route from '@ember/routing/route';
import { inject as service } from '@ember/service';

export default class CatchRoute extends Route {
    @service router;

    beforeModel() {
        // PR-C: caminho desconhecido não entra em login/rota stock; a guarda do
        // console desvia para "Use o console atual" (ou login, se sem sessão).
        return this.router.replaceWith('console.uso-atual');
    }
}
