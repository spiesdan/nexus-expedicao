/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (PR-C — tela "Use o console atual"). */
import Component from '@glimmer/component';
import { action } from '@ember/object';

export default class NexusConsoleUsoAtualComponent extends Component {
    @action
    focarTitulo(element) {
        element?.focus?.();
    }
}
