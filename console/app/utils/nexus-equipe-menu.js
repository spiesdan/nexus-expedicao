/* Modificado/adicionado pela Expedição Nexus em 2027-01-01 (P4.2-04 UI — menu Equipe › Turnos e horas). */
/**
 * Registro dinâmico do bloco "Equipe" › "Turnos e horas" no menu do console.
 * O item só existe quando a flag `p4_2_04_turnos` está ativa (default false);
 * a rota direta continua existindo e mostra S-12 quando desligada.
 */
export const MENU_EQUIPE = {
    id: 'equipe',
    slug: 'equipe',
    titulo: 'Equipe',
    route: 'console.turnos-e-horas',
    icone: 'users',
    // Ordem do menu (Design C-07): Pedidos (1), Cargas (2), Equipe (3).
    prioridade: 3,
    descricao: 'Turnos, intervalos, horas trabalhadas e disponibilidade da equipe.',
    item: {
        id: 'equipe-sc-turnos-e-horas',
        slug: 'turnos-e-horas',
        titulo: 'Turnos e horas',
        route: 'console.turnos-e-horas',
        icone: 'calendar-check',
        descricao: 'Turnos, intervalos, horas trabalhadas e disponibilidade da equipe.',
    },
};

export function ehItemMenuEquipe(item) {
    if (!item || typeof item !== 'object') return false;
    if (item.id === MENU_EQUIPE.id || item.slug === MENU_EQUIPE.slug) return true;
    if (item.id === MENU_EQUIPE.item.id || item.slug === MENU_EQUIPE.item.slug) return true;
    return item._parentId === MENU_EQUIPE.id && item._isShortcut === true;
}

export function sincronizarMenuEquipe(owner, ativo) {
    try {
        const registry = owner?.lookup?.('service:universe/registry-service');
        const menuService = owner?.lookup?.('service:universe/menu-service');
        if (!registry || !menuService) return false;
        const lista = registry.getRegistry('header', 'menu-item');
        const existentes = lista ? lista.filter((item) => ehItemMenuEquipe(item)) : [];
        if (ativo) {
            if (existentes.some((item) => item && item.id === MENU_EQUIPE.id && !item._isShortcut)) return true;
            menuService.registerHeaderMenuItem(MENU_EQUIPE.titulo, MENU_EQUIPE.route, {
                icon: MENU_EQUIPE.icone,
                priority: MENU_EQUIPE.prioridade,
                description: MENU_EQUIPE.descricao,
                shortcuts: [
                    {
                        title: MENU_EQUIPE.item.titulo,
                        description: MENU_EQUIPE.item.descricao,
                        icon: MENU_EQUIPE.item.icone,
                        route: MENU_EQUIPE.item.route,
                        slug: MENU_EQUIPE.item.slug,
                    },
                ],
            });
            return true;
        }
        if (existentes.length > 0 && typeof lista.removeObject === 'function') {
            for (const item of existentes) lista.removeObject(item);
        }
        return true;
    } catch {
        return false;
    }
}
