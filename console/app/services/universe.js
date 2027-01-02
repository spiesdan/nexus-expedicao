/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (PR-C — menu restrito ao BFF same-origin). */
import Base from '@fleetbase/ember-core/services/universe';
import { getOwner } from '@ember/application';
import { estadoDoConsole, filtrarMenuHeader } from '../utils/nexus-console-escopo';

/**
 * O menu de módulos do console (Dock, PhoneNav, barra de contexto, busca e
 * restauração de abas) só enxerga módulos Nexus com BFF same-origin: Pedidos,
 * Cargas (liberadas na janela do Recorte 1) e Equipe › Turnos e horas (só com
 * `p4_2_04_turnos`). O registry continua existindo para os módulos stock, mas
 * nenhum deles é oferecido no menu do console novo.
 */
export default class UniverseService extends Base {
    get headerMenuItems() {
        // Lê as flags reativas (nexus-p4209-flags) para que ligar/desligar um
        // módulo atualize Dock/PhoneNav/⌘K/busca sem reload. Sem serviço ou
        // com flags desligadas, só Pedidos (+ Cargas liberadas) aparecem.
        return filtrarMenuHeader(super.headerMenuItems, estadoDoConsole(getOwner(this)));
    }
}
