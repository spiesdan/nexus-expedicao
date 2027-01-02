/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (PR-C — menu restrito ao BFF same-origin). */
import { aplicarRecorteMenuConsole } from '../utils/nexus-console-escopo';

/**
 * PR-C: depois que as extensões rodam (setup-extensions), poda o menu de header
 * para "Pedidos" e bloqueia novos registros fora da allowlist (ex.: "Equipe"
 * quando a flag de Turnos liga). A guarda de navegação vive em
 * `routes/application.js` (willTransition/beforeModel), onde o Ember já tem a
 * rota ativa e o redirect é seguro.
 */
export function initialize(appInstance) {
    try {
        aplicarRecorteMenuConsole(appInstance);
    } catch {
        // serviço ausente: o filtro do serviço universe continua escondendo o resto
    }
}

export default {
    name: 'restringir-console',
    after: ['setup-extensions'],
    initialize,
};
