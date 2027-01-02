/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (Cargas F1 leitura — item de menu Cargas). */
/**
 * Item de menu "Cargas" (F1 leitura) no header do console, ao lado de
 * Pedidos. Não tem flag de organização: é liberado na mesma janela do BFF do
 * Recorte 1 (deploy combinado; rollback = digest anterior). A autorização é do
 * BFF (sessão do console + escopo `expedicao:read`); se a rota não responder,
 * a própria tela mostra o estado explícito (nunca casca vazia).
 */
export const MENU_CARGAS = {
    id: 'cargas',
    slug: 'cargas',
    titulo: 'Cargas',
    route: 'console.cargas',
    icone: 'truck',
    prioridade: 2,
    descricao: 'Cargas da organização (lista, detalhe, mapa e rota; somente leitura).',
};

let registradoNestaSessao = false;

export function ehItemMenuCargas(item) {
    if (!item || typeof item !== 'object') return false;
    return item.id === MENU_CARGAS.id || item.slug === MENU_CARGAS.slug;
}

export function sincronizarMenuCargas(owner) {
    try {
        const registry = owner?.lookup?.('service:universe/registry-service');
        const menuService = owner?.lookup?.('service:universe/menu-service');
        if (!registry || !menuService) return false;
        const lista = registry.getRegistry('header', 'menu-item');
        const existentes = lista ? lista.filter((item) => ehItemMenuCargas(item)) : [];
        if (existentes.length > 0) {
            registradoNestaSessao = true;
            return true;
        }
        if (registradoNestaSessao) return true;
        menuService.registerHeaderMenuItem(MENU_CARGAS.titulo, MENU_CARGAS.route, {
            icon: MENU_CARGAS.icone,
            priority: MENU_CARGAS.prioridade,
            description: MENU_CARGAS.descricao,
        });
        registradoNestaSessao = true;
        return true;
    } catch {
        return false;
    }
}

/** Só para teste: limpa a guarda de sessão. */
export function _resetMenuCargasParaTeste() {
    registradoNestaSessao = false;
}
