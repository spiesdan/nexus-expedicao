/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (P3.1b — adapter SSO do console ao BFF Nexus — ver MODIFICATIONS.md). */
/**
 * P3.1b — adapter SSO do console Ember ao BFF Nexus (desenho P3.1 v2, §2.1 e §9).
 *
 * O browser só fala same-origin com o BFF Nexus; a sessão é o cookie HttpOnly
 * `nexus_session` emitido pela porta do console. Este módulo é a parte sem
 * Ember do adapter (testável com `node --test`):
 *
 *  - `buscarContexto()` faz `GET /api/v1/expedicao/console/context` com
 *    `credentials: 'include'` e `cache: 'no-store'`, sem `Authorization`;
 *  - 200 com contexto válido → `dadosDaSessao()` devolve o conteúdo que o
 *    Ember Simple Auth guarda no store efêmero (memória). Nunca há token:
 *    nem de zona, nem Bearer, nem CSRF em storage;
 *  - 401 → o chamador redireciona ao login do Nexus (`/login?next=`) via
 *    `redirecionarLoginNexus()`; o console não tem form nem POST de login;
 *  - mutações levam o `X-CSRF-Token` da própria sessão (só em memória) e o
 *    logout chama `POST /api/v1/expedicao/console/logout`.
 *
 * O contexto é normalizado numa allowlist fechada (A8): campos desconhecidos
 * — `company_uuid`, `organization_id`, `token`, `session_id`, e-mail etc. — são
 * descartados e nunca chegam à sessão Ember.
 */

export const CONSOLE_ROOT_PATH = '/app/expedicao/console';
export const CONSOLE_CONTEXT_URL = '/api/v1/expedicao/console/context';
export const CONSOLE_LOGOUT_URL = '/api/v1/expedicao/console/logout';
export const NEXUS_LOGIN_PATH = '/login';
export const NEXUS_CONSOLE_AUTHENTICATOR = 'authenticator:nexus-console';
export const SSO_ORIGEM = 'nexus-console';

/** Erro do adapter SSO: carrega o status HTTP (0 = rede) e o código estável. */
export class ErroSsoConsole extends Error {
    constructor(status = 0, code = 'contexto_indisponivel', { redirecionandoLogin = false } = {}) {
        super(`SSO do console indisponível (${code}).`);
        this.name = 'ErroSsoConsole';
        this.status = status;
        this.code = code;
        this.redirecionandoLogin = redirecionandoLogin;
    }
}

function texto(valor) {
    return typeof valor === 'string' && valor.trim() ? valor.trim() : null;
}

function listaDeTextos(valor) {
    if (!Array.isArray(valor)) return [];
    return valor.map((item) => texto(item)).filter(Boolean);
}

function clonarPrimitivo(valor, profundidade = 0) {
    if (valor === null || typeof valor === 'string' || typeof valor === 'number' || typeof valor === 'boolean') {
        return valor;
    }
    if (profundidade >= 4) return undefined;
    if (Array.isArray(valor)) {
        return valor.map((item) => clonarPrimitivo(item, profundidade + 1)).filter((item) => item !== undefined);
    }
    if (typeof valor === 'object') {
        const saida = {};
        for (const [chave, item] of Object.entries(valor)) {
            const copia = clonarPrimitivo(item, profundidade + 1);
            if (copia !== undefined) saida[chave] = copia;
        }
        return saida;
    }
    return undefined;
}

function objetoDeFlags(valor) {
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return {};
    const saida = {};
    for (const [chave, item] of Object.entries(valor)) {
        if (typeof item === 'boolean' || typeof item === 'string' || typeof item === 'number') {
            saida[chave] = item;
        }
    }
    return saida;
}

function marcaPermitida(valor) {
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return null;
    const saida = {};
    for (const chave of ['nome', 'display_name', 'logo_claro', 'logo_escuro', 'logo', 'favicon', 'rampa_accent']) {
        if (valor[chave] === undefined) continue;
        const copia = clonarPrimitivo(valor[chave]);
        if (copia !== undefined) saida[chave] = copia;
    }
    return Object.keys(saida).length > 0 ? saida : null;
}

/**
 * Valida e normaliza o contexto do BFF (allowlist A8). Retorna `null` quando
 * falta o mínimo para abrir a sessão (usuário, CSRF por sessão, expiração).
 *
 * @param {*} bruto
 * @returns {Object|null}
 */
export function normalizarContexto(bruto) {
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;

    const usuarioBruto = bruto.usuario;
    const usuarioId = usuarioBruto && typeof usuarioBruto === 'object' ? texto(usuarioBruto.id) : null;
    if (!usuarioId) return null;

    const csrfToken = texto(bruto.csrf_token);
    const expiraEm = texto(bruto.expira_em);
    if (!csrfToken || !expiraEm || Number.isNaN(Date.parse(expiraEm))) return null;

    const organizacaoBruta = bruto.organizacao && typeof bruto.organizacao === 'object' ? bruto.organizacao : {};
    const capabilitiesBrutas = bruto.capabilities && typeof bruto.capabilities === 'object' ? bruto.capabilities : {};
    const buildBruto = bruto.build && typeof bruto.build === 'object' ? bruto.build : {};

    return {
        usuario: { id: usuarioId, nome: texto(usuarioBruto.nome) },
        organizacao: {
            id_publico: texto(organizacaoBruta.id_publico),
            nome: texto(organizacaoBruta.nome),
        },
        papel: texto(bruto.papel),
        escopo: listaDeTextos(bruto.escopo),
        capabilities: {
            read: capabilitiesBrutas.read === true,
            write: capabilitiesBrutas.write === true,
            dispatch: capabilitiesBrutas.dispatch === true,
            manage: capabilitiesBrutas.manage === true,
        },
        locale: texto(bruto.locale) || 'pt-BR',
        build: {
            version: texto(buildBruto.version),
            commit: texto(buildBruto.commit),
            source_url: texto(buildBruto.source_url),
        },
        marca: marcaPermitida(bruto.marca),
        flags: objetoDeFlags(bruto.flags),
        csrf_token: csrfToken,
        expira_em: expiraEm,
    };
}

/** Conteúdo da sessão Ember (store efêmero em memória). Sem `token`; `user` é o id do contexto. */
export function dadosDaSessao(contexto) {
    const normalizado = normalizarContexto(contexto);
    if (!normalizado) {
        throw new ErroSsoConsole(200, 'contexto_invalido');
    }
    return {
        ...normalizado,
        sso: SSO_ORIGEM,
        user: normalizado.usuario.id,
    };
}

/** Reconhece somente o que foi criado por este adapter e devolve o contexto normalizado. */
export function contextoDaSessao(autenticado) {
    if (!autenticado || typeof autenticado !== 'object' || autenticado.sso !== SSO_ORIGEM) return null;
    return normalizarContexto(autenticado);
}

/** CSRF da própria sessão (memória); nunca de storage nem de outra sessão. */
export function tokenCsrfDaSessao(autenticado) {
    const contexto = contextoDaSessao(autenticado);
    return contexto ? contexto.csrf_token : null;
}

/**
 * GET same-origin do contexto. Não lança por status HTTP: devolve o resultado
 * para o chamador decidir (401 → login Nexus; 200 inválido → falha fechada).
 *
 * @param {{ fetchImpl?: Function, url?: String }} [opcoes]
 * @returns {Promise<{ ok: Boolean, status: Number, code?: String, contexto?: Object }>}
 */
export async function buscarContexto({ fetchImpl, url = CONSOLE_CONTEXT_URL } = {}) {
    const buscar = fetchImpl || globalThis.fetch;
    let resposta;
    try {
        resposta = await buscar(url, {
            method: 'GET',
            credentials: 'include',
            cache: 'no-store',
            headers: { Accept: 'application/json' },
        });
    } catch {
        return { ok: false, status: 0, code: 'indisponivel' };
    }

    if (resposta.status === 401) {
        return { ok: false, status: 401, code: 'sessao_ausente' };
    }
    if (!resposta.ok) {
        return { ok: false, status: resposta.status, code: 'contexto_indisponivel' };
    }

    let corpo = null;
    try {
        corpo = await resposta.json();
    } catch {
        corpo = null;
    }
    const bruto = corpo && typeof corpo === 'object' ? (corpo.data ?? corpo) : null;
    const contexto = normalizarContexto(bruto);
    if (!contexto) {
        return { ok: false, status: resposta.status, code: 'contexto_invalido' };
    }
    return { ok: true, status: resposta.status, contexto };
}

/** Caminho same-origin para o `next` do login Nexus (nunca a própria tela de login do console). */
export function caminhoDeRetornoConsole(location) {
    const pathname = typeof location?.pathname === 'string' ? location.pathname : '';
    const search = typeof location?.search === 'string' ? location.search : '';
    const ehConsole = pathname === CONSOLE_ROOT_PATH || pathname.startsWith(`${CONSOLE_ROOT_PATH}/`);
    if (!ehConsole) return CONSOLE_ROOT_PATH;
    const base = pathname === `${CONSOLE_ROOT_PATH}/` ? CONSOLE_ROOT_PATH : pathname;
    if (/\/auth\/?$/.test(base)) return CONSOLE_ROOT_PATH;
    return `${base}${search && !base.includes('?') ? search : ''}`;
}

/** URL do login do Nexus com `next` same-origin; entrada hostil cai na raiz do console. */
export function urlLoginNexus(destino) {
    const seguro = typeof destino === 'string' && destino.startsWith('/') && !destino.startsWith('//') && !destino.includes('\\') ? destino : CONSOLE_ROOT_PATH;
    return `${NEXUS_LOGIN_PATH}?next=${encodeURIComponent(seguro)}`;
}

/** Navega para o login do Nexus substituindo a entrada atual (sem loop no botão voltar). */
export function redirecionarLoginNexus({ location = globalThis.location, destino } = {}) {
    const url = urlLoginNexus(destino ?? caminhoDeRetornoConsole(location));
    try {
        location.replace(url);
    } catch {
        try {
            location.assign(url);
        } catch {
            // sem location (teste/SSR): o chamador ainda recebe a URL
        }
    }
    return url;
}

/** POST de logout no BFF (revoga a sessão opaca e limpa o cookie); idempotente no servidor. */
export async function sairConsole({ csrfToken, fetchImpl } = {}) {
    const buscar = fetchImpl || globalThis.fetch;
    const headers = { Accept: 'application/json' };
    if (typeof csrfToken === 'string' && csrfToken) {
        headers['X-CSRF-Token'] = csrfToken;
    }
    try {
        const resposta = await buscar(CONSOLE_LOGOUT_URL, {
            method: 'POST',
            credentials: 'include',
            cache: 'no-store',
            headers,
        });
        return { ok: Boolean(resposta.ok), status: resposta.status };
    } catch {
        return { ok: false, status: 0 };
    }
}
