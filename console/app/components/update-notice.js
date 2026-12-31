import Component from '@glimmer/component';

/**
 * Modificado/adicionado pela Expedição Nexus em 2026-12-30 (P3.0, ver MODIFICATIONS.md).
 * P3.0/P3.1: aviso de atualização do fornecedor (updates/status) e localStorage
 * removidos; o componente não renderiza nada.
 */
export default class UpdateNoticeComponent extends Component {
    get shouldRender() {
        return false;
    }
}
