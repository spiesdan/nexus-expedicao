/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (P4.3 Fase 1 — menu Pedidos). */
/**
 * Item de menu "Pedidos" (comercial) no header do console.
 *
 * É função central (sem flag de módulo): o item aparece para qualquer sessão
 * autenticada do console; quem autoriza a leitura é o BFF (sessão de console
 * + escopo `expedicao:read`, tenant só da sessão). A rota direta
 * `/pedidos` continua existindo mesmo se o menu não registrar.
 */
export const MENU_PEDIDOS = {
    id: 'pedidos-comerciais',
    slug: 'pedidos',
    titulo: 'Pedidos',
    route: 'console.pedidos',
    icone: 'file-lines',
    prioridade: 1,
    descricao: 'Pedidos comerciais da organização (lista e detalhe, somente leitura).',
};

let registradoNestaSessao = false;

export function ehItemMenuPedidos(item) {
    if (!item || typeof item !== 'object') return false;
    return item.id === MENU_PEDIDOS.id || item.slug === MENU_PEDIDOS.slug;
}

export function sincronizarMenuPedidos(owner) {
    try {
        const registry = owner?.lookup?.('service:universe/registry-service');
        const menuService = owner?.lookup?.('service:universe/menu-service');
        if (!registry || !menuService) return false;
        const lista = registry.getRegistry('header', 'menu-item');
        const existentes = lista ? lista.filter((item) => ehItemMenuPedidos(item)) : [];
        if (existentes.length > 0) {
            registradoNestaSessao = true;
            return true;
        }
        if (registradoNestaSessao) return true;
        menuService.registerHeaderMenuItem(MENU_PEDIDOS.titulo, MENU_PEDIDOS.route, {
            icon: MENU_PEDIDOS.icone,
            priority: MENU_PEDIDOS.prioridade,
            description: MENU_PEDIDOS.descricao,
        });
        registradoNestaSessao = true;
        return true;
    } catch {
        return false;
    }
}

/** Só para teste: limpa a guarda de sessão. */
export function _resetMenuPedidosParaTeste() {
    registradoNestaSessao = false;
}
