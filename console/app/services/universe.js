/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (PR-C — menu restrito ao BFF same-origin). */
import Base from '@fleetbase/ember-core/services/universe';
import { filtrarMenuHeader } from '../utils/nexus-console-escopo';

/**
 * PR-C: o menu de módulos do console (Dock, PhoneNav, barra de contexto, busca
 * e restauração de abas) só enxerga o que tem BFF same-origin nesta fase:
 * o item "Pedidos" (`console.pedidos`). O registry continua existindo para os
 * módulos stock, mas nenhum deles é oferecido no menu do console novo.
 */
export default class UniverseService extends Base {
    get headerMenuItems() {
        return filtrarMenuHeader(super.headerMenuItems);
    }
}
