/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (reabertura do menu por módulo Nexus atrás de flag/estado). */
/**
 * Escopo do console Ember para a Fase 1 atrás do BFF same-origin do Nexus.
 *
 * Regra mestra: o console só oferece telas cujo BFF Nexus responde na mesma
 * origem — Pedidos (`console.pedidos`/`console.pedido`), Cargas F1 leitura
 * (`console.cargas`/`console.carga`), Equipe › Turnos e horas
 * (`console.turnos-e-horas`) e Configurações › Expedição/Operação ao vivo/
 * Análises. Nenhuma tela stock Fleet-Ops/IAM/Ledger/Valhalla/Vroom/Config/
 * Account/Notificações/Admin/virtuais entra no menu; rota direta stock cai em
 * "Use o console atual" com link same-origin `/app/expedicao`.
 *
 * Módulos com flag de organização (`p4_2_04_turnos`, `p4_2_08_rastreio`,
 * `p4_2_09_relatorios_settings`) nascem desligados: o item só existe quando o
 * serviço reativo `nexus-p4209-flags` está ativo. A rota direta desses módulos
 * segue permitida e o próprio módulo mostra o S-12 quando desligado. Cargas
 * não tem flag própria: entra na janela combinada com o BFF do Recorte 1 e o
 * gate é a constante `CONSOLE_CARGAS_LIBERADAS` (rollback = digest anterior).
 */

/** Caminho same-origin da UI antiga (console atual), servido pelo Nexus. */
export const CONSOLE_ATUAL_PATH = '/app/expedicao';

export const CONSOLE_ROTA_PEDIDOS = 'console.pedidos';
export const CONSOLE_ROTA_PEDIDO = 'console.pedido';
export const CONSOLE_ROTA_CARGAS = 'console.cargas';
export const CONSOLE_ROTA_CARGA = 'console.carga';
export const CONSOLE_ROTA_TURNOS = 'console.turnos-e-horas';
export const CONSOLE_ROTA_CONFIG_EXPEDICAO = 'console.settings.expedicao';
export const CONSOLE_ROTA_CONFIG_OPERACAO = 'console.settings.operacao-ao-vivo';
export const CONSOLE_ROTA_CONFIG_ANALISES = 'console.settings.analises';
export const CONSOLE_ROTA_RESTRITA = 'console.uso-atual';
export const CONSOLE_ROTA_LOGIN = 'auth.login';

/** Cargas F1 leitura liberada nesta janela (BFF Recorte 1 + console no mesmo deploy). */
export const CONSOLE_CARGAS_LIBERADAS = true;

/** Rotas que o console pode renderizar (módulos Nexus + tela restrita + login). */
export const CONSOLE_ROTAS_PERMITIDAS = Object.freeze([
    CONSOLE_ROTA_PEDIDOS,
    CONSOLE_ROTA_PEDIDO,
    CONSOLE_ROTA_CARGAS,
    CONSOLE_ROTA_CARGA,
    CONSOLE_ROTA_RESTRITA,
    CONSOLE_ROTA_TURNOS,
    CONSOLE_ROTA_CONFIG_EXPEDICAO,
    CONSOLE_ROTA_CONFIG_OPERACAO,
    CONSOLE_ROTA_CONFIG_ANALISES,
    // A entrada de sessão do console continua existindo; não é tela de módulo.
    CONSOLE_ROTA_LOGIN,
]);

/** Raízes do console: a home stock (painel) não tem BFF nesta fase; cai em Pedidos. */
export const CONSOLE_ROTAS_RAIZ = Object.freeze(['console.home', 'console.index', 'console']);

export const CONSOLE_MENU_PEDIDOS_ID = 'pedidos-comerciais';
export const CONSOLE_MENU_PEDIDOS_SLUG = 'pedidos';
export const CONSOLE_MENU_PEDIDOS_ROTA = 'console.pedidos';

export const CONSOLE_MENU_CARGAS_ID = 'cargas';
export const CONSOLE_MENU_CARGAS_SLUG = 'cargas';
export const CONSOLE_MENU_CARGAS_ROTA = 'console.cargas';

export const CONSOLE_MENU_EQUIPE_ID = 'equipe';
export const CONSOLE_MENU_EQUIPE_SLUG = 'equipe';
export const CONSOLE_MENU_TURNOS_ROTA = 'console.turnos-e-horas';

/** Estado padrão: flags de módulo desligadas (default OFF) e Cargas conforme a janela. */
export function estadoConsolePadrao(estado = {}) {
    const e = estado && typeof estado === 'object' ? estado : {};
    return {
        turnosAtivo: e.turnosAtivo === true,
        rastreioAtivo: e.rastreioAtivo === true,
        relatoriosAtivo: e.relatoriosAtivo === true,
        cargasDisponivel: CONSOLE_CARGAS_LIBERADAS && e.cargasDisponivel !== false,
    };
}

/** Lê o estado das flags no owner (application instance); sem serviço → tudo OFF. */
export function estadoDoConsole(owner) {
    try {
        const flags = owner?.lookup?.('service:nexus-p4209-flags');
        return estadoConsolePadrao({
            turnosAtivo: flags?.turnosAtivo === true,
            rastreioAtivo: flags?.rastreioAtivo === true,
            relatoriosAtivo: flags?.relatoriosAtivo === true,
        });
    } catch {
        return estadoConsolePadrao({});
    }
}

/**
 * Decide o que fazer com uma transição para `targetName`.
 *
 * - `permitir`: módulos Nexus (Pedidos, Cargas quando liberadas, Turnos e
 *   horas, Configurações › Expedição/Operação ao vivo/Análises), a tela
 *   restrita e o login do console.
 * - `redirecionar` para `console.pedidos`: raiz do console (home stock).
 * - `restringir` para `console.uso-atual`: todo o resto (stock sem BFF,
 *   virtuais, catch/404, Account, Configurações stock) e Cargas se o gate
 *   `cargasDisponivel` estiver desligado.
 *
 * @param {String|null|undefined} targetName
 * @param {Object} [estado]
 * @returns {{ acao: 'permitir'|'redirecionar'|'restringir', para: String|null }}
 */
export function decisaoRotaConsole(targetName, estado = {}) {
    if (typeof targetName !== 'string' || targetName.length === 0) {
        return { acao: 'restringir', para: CONSOLE_ROTA_RESTRITA };
    }
    const st = estadoConsolePadrao(estado);
    if (targetName === CONSOLE_ROTA_CARGAS || targetName === CONSOLE_ROTA_CARGA) {
        return st.cargasDisponivel
            ? { acao: 'permitir', para: null }
            : { acao: 'restringir', para: CONSOLE_ROTA_RESTRITA };
    }
    if (CONSOLE_ROTAS_PERMITIDAS.includes(targetName)) {
        return { acao: 'permitir', para: null };
    }
    if (CONSOLE_ROTAS_RAIZ.includes(targetName)) {
        return { acao: 'redirecionar', para: CONSOLE_ROTA_PEDIDOS };
    }
    return { acao: 'restringir', para: CONSOLE_ROTA_RESTRITA };
}

function ehItemPedidos(item) {
    return (
        item.id === CONSOLE_MENU_PEDIDOS_ID ||
        item.slug === CONSOLE_MENU_PEDIDOS_SLUG ||
        item.route === CONSOLE_MENU_PEDIDOS_ROTA
    );
}

function itemPedidosPermitido(item) {
    if (!ehItemPedidos(item)) return false;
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

function itemCargasPermitido(item, st) {
    const ehCargas =
        item.route === CONSOLE_MENU_CARGAS_ROTA &&
        (item.id === CONSOLE_MENU_CARGAS_ID ||
            item.slug === CONSOLE_MENU_CARGAS_SLUG ||
            item.title === 'Cargas' ||
            item.titulo === 'Cargas');
    if (item._isShortcut === true) {
        return st.cargasDisponivel && item._parentId === CONSOLE_MENU_CARGAS_ID && item.route === CONSOLE_MENU_CARGAS_ROTA;
    }
    return st.cargasDisponivel && ehCargas;
}

function itemEquipePermitido(item, st) {
    if (!st.turnosAtivo) return false;
    if (item._isShortcut === true) {
        return item._parentId === CONSOLE_MENU_EQUIPE_ID && item.route === CONSOLE_MENU_TURNOS_ROTA;
    }
    return (
        item.route === CONSOLE_MENU_TURNOS_ROTA &&
        (item.id === CONSOLE_MENU_EQUIPE_ID ||
            item.slug === CONSOLE_MENU_EQUIPE_SLUG ||
            item.title === 'Equipe' ||
            item.titulo === 'Equipe')
    );
}

/**
 * Só itens de módulos Nexus liberados passam para o menu (header/Dock/
 * PhoneNav/⌘K/busca): Pedidos, Cargas (quando liberadas) e Equipe › Turnos e
 * horas (somente com `p4_2_04_turnos` ativo). O resto nunca.
 *
 * @param {Object|null|undefined} item
 * @param {Object} [estado]
 * @returns {Boolean}
 */
export function itemMenuHeaderPermitido(item, estado = {}) {
    if (!item || typeof item !== 'object') return false;
    const st = estadoConsolePadrao(estado);
    if (ehItemPedidos(item)) return itemPedidosPermitido(item);
    if (itemCargasPermitido(item, st)) return true;
    if (itemEquipePermitido(item, st)) return true;
    // Rejeita também itens de Cargas/Equipe quando o estado não libera.
    return false;
}

/**
 * @param {Array} itens
 * @param {Object} [estado]
 * @returns {Array}
 */
export function filtrarMenuHeader(itens, estado = {}) {
    if (!Array.isArray(itens)) return [];
    return itens.filter((item) => itemMenuHeaderPermitido(item, estado));
}

function ehAtalhosPedidosVazio(options) {
    return !options || !Array.isArray(options.shortcuts) || options.shortcuts.length === 0;
}

function ehAtalhoEquipeValido(options) {
    const atalhos = options && Array.isArray(options.shortcuts) ? options.shortcuts : [];
    if (atalhos.length !== 1) return false;
    const atalho = atalhos[0];
    if (!atalho || typeof atalho !== 'object') return false;
    return atalho.title === 'Turnos e horas' && atalho.route === CONSOLE_MENU_TURNOS_ROTA;
}

/**
 * Chamada a `menuService.registerHeaderMenuItem(...)` só passa para os três
 * módulos Nexus liberados (Pedidos, Cargas quando liberadas, Equipe › Turnos e
 * horas com a flag ativa). Extensões stock e qualquer outro módulo ficam de
 * fora, preservando a allowlist de menu.
 *
 * @param {String|Object} itemOrTitle
 * @param {String|null} route
 * @param {Object} options
 * @param {Object} [estado]
 * @returns {Boolean}
 */
export function chamadaRegistroMenuPermitida(itemOrTitle, route = null, options = {}, estado = {}) {
    const st = estadoConsolePadrao(estado);
    if (itemOrTitle && typeof itemOrTitle === 'object') {
        return itemMenuHeaderPermitido(itemOrTitle, st);
    }
    if (typeof itemOrTitle !== 'string') return false;
    const titulo = itemOrTitle.trim();
    if (titulo === 'Pedidos') {
        if (route !== CONSOLE_MENU_PEDIDOS_ROTA) return false;
        if (!ehAtalhosPedidosVazio(options)) return false;
        return true;
    }
    if (titulo === 'Cargas') {
        if (!st.cargasDisponivel) return false;
        if (route !== CONSOLE_MENU_CARGAS_ROTA) return false;
        if (!ehAtalhosPedidosVazio(options)) return false;
        return true;
    }
    if (titulo === 'Equipe') {
        if (!st.turnosAtivo) return false;
        if (route !== CONSOLE_MENU_TURNOS_ROTA) return false;
        if (!ehAtalhoEquipeValido(options)) return false;
        return true;
    }
    return false;
}

/**
 * Aplica o recorte no registry de header do console: remove itens stock já
 * registrados e envolve `registerHeaderMenuItem` para bloquear novos módulos
 * fora da allowlist. Idempotente por serviço. O estado das flags é lido a cada
 * chamada (reativo pelo serviço `nexus-p4209-flags`).
 *
 * @param {Object} owner application instance / service context
 * @param {Function} [obterEstado] opcional para teste
 * @returns {Boolean}
 */
export function aplicarRecorteMenuConsole(owner, obterEstado = null) {
    try {
        const registry = owner?.lookup?.('service:universe/registry-service');
        const menuService = owner?.lookup?.('service:universe/menu-service');
        if (!registry || !menuService) return false;
        const estadoAtual = () => {
            try {
                return typeof obterEstado === 'function' ? estadoConsolePadrao(obterEstado()) : estadoDoConsole(owner);
            } catch {
                return estadoConsolePadrao({});
            }
        };

        const lista = registry.getRegistry?.('header', 'menu-item');
        const estadoInicial = estadoAtual();
        if (lista) {
            for (const item of [...lista]) {
                if (itemMenuHeaderPermitido(item, estadoInicial)) continue;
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
                if (!chamadaRegistroMenuPermitida(itemOrTitle, route, options, estadoAtual())) return undefined;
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
