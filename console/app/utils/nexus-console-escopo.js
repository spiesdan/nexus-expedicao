/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (PR-C — menu/rotas restritos ao BFF same-origin). */
/**
 * Recorte do console Ember para a Fase 1 atrás do BFF same-origin do Nexus.
 *
 * Nesta fase o console só pode oferecer telas cujo BFF já responde na mesma
 * origem: Pedidos Fase 1 (`console.pedidos` e `console.pedido`). Qualquer outra
 * rota stock sem BFF (Fleet-Ops, IAM, Ledger, Valhalla, Vroom, Configurações,
 * Conta, Notificações, Turnos e horas, telas virtuais, admin etc.) é desviada
 * para a tela "Use o console atual", com link para a UI antiga em
 * `/app/expedicao/antigo` (mesma origem do Nexus; nunca o domínio da zona).
 *
 * O menu de módulos (Dock/PhoneNav/busca) também só mostra "Pedidos": o
 * serviço `universe` filtra `headerMenuItems` por esta allowlist e um
 * initializer poda o registry de header e bloqueia novos registros fora dela.
 */

/** Caminho same-origin da UI antiga (console atual), servido pelo Nexus. */
export const CONSOLE_ATUAL_PATH = '/app/expedicao/antigo';

export const CONSOLE_ROTA_PEDIDOS = 'console.pedidos';
export const CONSOLE_ROTA_PEDIDO = 'console.pedido';
export const CONSOLE_ROTA_RESTRITA = 'console.uso-atual';
export const CONSOLE_ROTA_LOGIN = 'auth.login';

/** Rotas que o console pode renderizar nesta fase. */
export const CONSOLE_ROTAS_PERMITIDAS = Object.freeze([
    CONSOLE_ROTA_PEDIDOS,
    CONSOLE_ROTA_PEDIDO,
    CONSOLE_ROTA_RESTRITA,
    // A entrada de sessão do console continua existindo; não é tela de módulo.
    CONSOLE_ROTA_LOGIN,
]);

/** Raízes do console: a home stock (painel) não tem BFF nesta fase; cai em Pedidos. */
export const CONSOLE_ROTAS_RAIZ = Object.freeze(['console.home', 'console.index', 'console']);

export const CONSOLE_MENU_PEDIDOS_ID = 'pedidos-comerciais';
export const CONSOLE_MENU_PEDIDOS_SLUG = 'pedidos';
export const CONSOLE_MENU_PEDIDOS_ROTA = 'console.pedidos';

/**
 * Decide o que fazer com uma transição para `targetName`.
 *
 * - `permitir`: Pedidos F1, a tela restrita e o login do console.
 * - `redirecionar` para `console.pedidos`: raiz do console (home stock).
 * - `restringir` para `console.uso-atual`: todo o resto (rotas stock sem BFF,
 *   engenharias montadas, virtuais, catch/404 e qualquer nome desconhecido).
 *
 * @param {String|null|undefined} targetName
 * @returns {{ acao: 'permitir'|'redirecionar'|'restringir', para: String|null }}
 */
export function decisaoRotaConsole(targetName) {
    if (typeof targetName !== 'string' || targetName.length === 0) {
        return { acao: 'restringir', para: CONSOLE_ROTA_RESTRITA };
    }
    if (CONSOLE_ROTAS_PERMITIDAS.includes(targetName)) {
        return { acao: 'permitir', para: null };
    }
    if (CONSOLE_ROTAS_RAIZ.includes(targetName)) {
        return { acao: 'redirecionar', para: CONSOLE_ROTA_PEDIDOS };
    }
    return { acao: 'restringir', para: CONSOLE_ROTA_RESTRITA };
}

/**
 * Só o item de menu "Pedidos" (e eventuais atalhos filhos dele) pode aparecer
 * no header/Dock/PhoneNav/busca do console nesta fase.
 *
 * @param {Object|null|undefined} item
 * @returns {Boolean}
 */
export function itemMenuHeaderPermitido(item) {
    if (!item || typeof item !== 'object') return false;
    const ehPedidos =
        item.id === CONSOLE_MENU_PEDIDOS_ID ||
        item.slug === CONSOLE_MENU_PEDIDOS_SLUG ||
        item.route === CONSOLE_MENU_PEDIDOS_ROTA;
    if (!ehPedidos) return false;
    if (item._isShortcut === true) {
        return (
            item._parentId === CONSOLE_MENU_PEDIDOS_ID ||
            item._parentSlug === CONSOLE_MENU_PEDIDOS_SLUG ||
            item._parentId === undefined
        );
    }
    // O item principal precisa ser o "Pedidos" da rota console.pedidos.
    return (
        item.route === CONSOLE_MENU_PEDIDOS_ROTA &&
        (item.id === CONSOLE_MENU_PEDIDOS_ID ||
            item.slug === CONSOLE_MENU_PEDIDOS_SLUG ||
            item.title === 'Pedidos' ||
            item.titulo === 'Pedidos')
    );
}

/**
 * @param {Array} itens
 * @returns {Array}
 */
export function filtrarMenuHeader(itens) {
    if (!Array.isArray(itens)) return [];
    return itens.filter(itemMenuHeaderPermitido);
}

/**
 * Chamada a `menuService.registerHeaderMenuItem(...)` só passa se for o
 * registro do item Pedidos (string "Pedidos" + rota console.pedidos ou objeto
 * já normalizado equivalente).
 *
 * @param {String|Object} itemOrTitle
 * @param {String|null} route
 * @param {Object} options
 * @returns {Boolean}
 */
export function chamadaRegistroMenuPermitida(itemOrTitle, route = null, options = {}) {
    if (itemOrTitle && typeof itemOrTitle === 'object') {
        return itemMenuHeaderPermitido(itemOrTitle);
    }
    if (typeof itemOrTitle !== 'string') return false;
    if (itemOrTitle.trim() !== 'Pedidos') return false;
    if (route !== CONSOLE_MENU_PEDIDOS_ROTA) return false;
    if (options && Array.isArray(options.shortcuts) && options.shortcuts.length > 0) {
        // Pedidos F1 não tem atalhos; não deixamos outro módulo pegar carona.
        return false;
    }
    return true;
}

/**
 * Aplica o recorte no registry de header do console: remove itens stock já
 * registrados e envolve `registerHeaderMenuItem` para bloquear novos módulos
 * fora da allowlist (ex.: "Equipe" ativado por flag). Idempotente por serviço.
 *
 * @param {Object} owner application instance / service context
 * @returns {Boolean}
 */
export function aplicarRecorteMenuConsole(owner) {
    try {
        const registry = owner?.lookup?.('service:universe/registry-service');
        const menuService = owner?.lookup?.('service:universe/menu-service');
        if (!registry || !menuService) return false;

        const lista = registry.getRegistry?.('header', 'menu-item');
        if (lista) {
            for (const item of [...lista]) {
                if (itemMenuHeaderPermitido(item)) continue;
                if (typeof lista.removeObject === 'function') {
                    lista.removeObject(item);
                } else if (typeof lista.splice === 'function') {
                    const indice = lista.indexOf(item);
                    if (indice >= 0) lista.splice(indice, 1);
                }
            }
        }

        if (typeof menuService.registerHeaderMenuItem === 'function' && !menuService.__nexusRecorteConsole) {
            const original = menuService.registerHeaderMenuItem;
            menuService.registerHeaderMenuItem = function (itemOrTitle, route = null, options = {}) {
                if (!chamadaRegistroMenuPermitida(itemOrTitle, route, options)) return undefined;
                return original.call(this, itemOrTitle, route, options);
            };
            try {
                Object.defineProperty(menuService, '__nexusRecorteConsole', {
                    value: true,
                    configurable: true,
                    enumerable: false,
                    writable: false,
                });
            } catch {
                menuService.__nexusRecorteConsole = true;
            }
        }
        return true;
    } catch {
        return false;
    }
}
