/* Modificado/adicionado pela Expedição Nexus em 2027-01-01 (P4.2-08 UI — Operação ao vivo / rastreio). */
/**
 * Cliente, normalizadores e dicionário de apresentação da P4.2-08
 * (contrato `p4208-v1`, D-9 fechado com Design em 2027-01-01).
 *
 * Tudo same-origin: o browser fala SOMENTE com o BFF do console
 * (`/api/v1/expedicao/rastreio/**`), com sessão + CSRF + Idempotency-Key nas
 * mutações. A API key da organização e o token/PIN nunca passam por aqui além
 * do necessário: o `token` só existe na resposta 201 do diálogo de criação e
 * nunca é persistido, logado ou incluído na URL do console.
 */

// PONTO ÚNICO do base URL do BFF de rastreio no console (same-origin).
// Trocar SÓ esta constante (e o mock das capturas) se o path mudar.
export const P4208_BFF_BASE = '/api/v1/expedicao/rastreio';
export const CONSOLE_CONTEXT_URL = '/api/v1/expedicao/console/context';
export const FLAG_RASTREIO = 'p4_2_08_rastreio';
export const POLLING_MS = 10000;
export const LIMITE_AUDITORIA_MIN = 1;
export const LIMITE_AUDITORIA_MAX = 200;
export const LIMITE_AUDITORIA_PADRAO = 50;

export const VALIDADES_LINK = [
    { valor: 15, rotulo: '15 minutos' },
    { valor: 60, rotulo: '1 hora' },
    { valor: 360, rotulo: '6 horas' },
    { valor: 1440, rotulo: '24 horas (padrão)' },
    { valor: 10080, rotulo: '7 dias' },
];

export const PERIODOS_AO_VIVO = [
    { chave: '15m', rotulo: 'Últimos 15 min', segundos: 900 },
    { chave: '30m', rotulo: 'Últimos 30 min', segundos: 1800 },
    { chave: '1h', rotulo: 'Última hora', segundos: 3600 },
    { chave: '24h', rotulo: 'Últimas 24 h', segundos: 86400 },
    { chave: 'custom', rotulo: 'Personalizado', segundos: null },
];

export const STATUS_AO_VIVO = [
    { valor: 'todos', rotulo: 'Todos em rota' },
    { valor: 'dispatched', rotulo: 'Despachado' },
    { valor: 'started', rotulo: 'Iniciado' },
];

/** Dicionário P3.2 de status de pedido no console (nunca o slug cru). */
export const STATUS_PEDIDO = {
    created: 'Criado',
    ready: 'Pronto',
    dispatched: 'Despachado',
    started: 'Iniciado',
    completed: 'Concluído',
    canceled: 'Cancelado',
    cancelled: 'Cancelado',
    failed: 'Falhou',
    attempt_failed: 'Tentativa de entrega falhou',
    returning: 'Retornando ao depósito',
    returned: 'Devolvido ao depósito',
    sem_status: 'Sem status',
};

/** D-9 — vocabulário público fechado (nunca o slug cru). */
export const STATUS_PUBLICO = {
    preparando: 'Em preparação',
    em_rota: 'Em rota',
    entregue: 'Entregue',
    cancelado: 'Cancelado',
};

export const EVENTOS_PUBLICOS_APROVADOS = ['Pedido criado', 'Saiu para entrega', 'Tentativa de entrega registrada', 'Entrega concluída', 'Pedido cancelado'];

export const INSTRUCOES_PUBLICAS = {
    entrega_em_rota: 'Seu pedido está em rota de entrega.',
    preparando: 'Seu pedido está em preparação.',
    entrega_concluida: 'Seu pedido foi entregue.',
    pedido_cancelado: 'Seu pedido foi cancelado.',
};

export const PROVAS_PUBLICAS = {
    foto_entrega: 'Foto da entrega',
    assinatura: 'Assinatura da entrega',
};

export const STATUS_LINK = {
    ativo: 'Ativo',
    expirado: 'Expirado',
    revogado: 'Revogado',
};

export const ACOES_AUDITORIA_RASTREIO = {
    'link.criado': 'Link de rastreio criado',
    'link.revogado': 'Link de rastreio revogado',
    'live.consultado': 'Consulta à operação ao vivo',
    'publico.consultado': 'Consulta pública ao rastreio',
};

export const ATORES_AUDITORIA_RASTREIO = {
    usuario: 'Usuário',
    api_key: 'Chave de API da organização',
    sistema: 'Serviço interno',
    servico: 'Serviço interno',
    interno: 'Serviço interno',
    publico: 'Público',
};

const DETALHES_AUDITORIA = [
    ['numero', 'Pedido'],
    ['expira_em', 'Expira em'],
    ['exigir_pin', 'Exige PIN'],
    ['expor_provas', 'Comprovantes'],
    ['limite', 'Limite'],
    ['resultados', 'Resultados'],
    ['status', 'Status'],
];

export const MENSAGENS = {
    sessao: 'Sua sessão expirou. Entre novamente para continuar.',
    leitura: 'Você não tem permissão para ver a operação ao vivo. Peça a um gestor da sua organização.',
    criarLink: 'Você não tem permissão para criar links de rastreio. Peça a um gestor da sua organização.',
    revogarLink: 'Você não tem permissão para revogar links de rastreio. Peça a um gestor da sua organização.',
    muitasTentativas: 'Muitas tentativas. Aguarde um momento e tente novamente.',
    servidor: 'Não foi possível falar com o servidor agora. Tente novamente em instantes.',
    envio: 'Não foi possível enviar os dados. Tente novamente.',
    s12Titulo: 'Este recurso não está ativado para esta organização',
    s12Texto: 'Fale com o administrador da sua organização para ativar este recurso.',
    notaLeitura: 'Você tem acesso de leitura. Só um gestor pode criar ou revogar links de rastreio.',
    registroSomenteLeitura: 'Registro somente leitura: as alterações são registradas em sequência e não podem ser editadas nem excluídas. Mostra apenas alterações desta organização.',
};

export function caminhoSeguro(url) {
    if (typeof url !== 'string' || !url.startsWith('/') || url.startsWith('//')) return null;
    if (url.includes('\\')) return null;
    for (let i = 0; i < url.length; i += 1) {
        if (url.charCodeAt(i) < 0x20) return null;
    }
    return url;
}

export class ErroP4208 extends Error {
    constructor(status, code, message, erros = null, retryAfter = null) {
        super(message);
        this.name = 'ErroP4208';
        this.status = status;
        this.code = code;
        this.erros = erros;
        this.retryAfter = retryAfter;
    }
}

export function erroNormalizado(erro) {
    return {
        status: Number(erro?.status) || 0,
        code: erro?.code ?? 'erro',
        message: erro?.message ?? 'Não foi possível concluir a operação.',
        erros: erro?.erros && typeof erro.erros === 'object' ? erro.erros : null,
        retryAfter: Number.isFinite(Number(erro?.retryAfter)) ? Number(erro.retryAfter) : null,
    };
}

function extrairErro(corpo, status) {
    const fonte = corpo && typeof corpo === 'object' ? corpo : {};
    const erro = fonte.error;
    const objeto = erro && typeof erro === 'object' ? erro : null;
    const code =
        objeto?.codigo ??
        objeto?.code ??
        fonte.codigo ??
        fonte.code ??
        (status === 403
            ? 'forbidden_role'
            : status === 404
              ? 'nao_encontrado'
              : status === 409
                ? 'state_conflict'
                : status === 422
                  ? 'payload_invalido'
                  : status === 429
                    ? 'muitas_requisicoes'
                    : 'erro');
    const message = typeof erro === 'string' ? erro : (objeto?.message ?? objeto?.mensagem ?? fonte.message ?? null);
    const erros = fonte.erros ?? fonte.errors ?? objeto?.erros ?? objeto?.errors ?? null;
    return { code, message, erros: erros && typeof erros === 'object' ? erros : null };
}

function gerarIdempotencyKey() {
    try {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    } catch {
        // fallback abaixo
    }
    return `p4208-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export async function requisitar08(caminho, { method = 'GET', body = null, ctx = null, idempotencyKey = null } = {}) {
    const url = caminhoSeguro(caminho);
    if (!url) throw new ErroP4208(400, 'invalid_path', 'Caminho inválido.');
    const headers = { Accept: 'application/json' };
    const opcoes = { method, credentials: 'same-origin', cache: 'no-store', headers };
    if (body !== null && method !== 'GET' && method !== 'HEAD') {
        headers['Content-Type'] = 'application/json';
        opcoes.body = JSON.stringify(body);
        const token = ctx?.csrf_token ?? ctx?.csrfToken ?? (typeof window !== 'undefined' ? window.__NEXUS_CONTEXT__?.csrf_token : null);
        if (token) headers['X-CSRF-Token'] = token;
        headers['Idempotency-Key'] = idempotencyKey || gerarIdempotencyKey();
    } else if (method !== 'GET' && method !== 'HEAD') {
        const token = ctx?.csrf_token ?? ctx?.csrfToken ?? (typeof window !== 'undefined' ? window.__NEXUS_CONTEXT__?.csrf_token : null);
        if (token) headers['X-CSRF-Token'] = token;
        headers['Idempotency-Key'] = idempotencyKey || gerarIdempotencyKey();
    }
    let resposta;
    try {
        resposta = await fetch(url, opcoes);
    } catch {
        throw new ErroP4208(0, 'unavailable', MENSAGENS.servidor);
    }
    const retryAfter = Number.parseInt(resposta?.headers?.get?.('Retry-After') ?? '', 10);
    let corpo = null;
    if (resposta.status !== 204) {
        try {
            corpo = await resposta.json();
        } catch {
            corpo = null;
        }
    }
    if (!resposta.ok) {
        const e = extrairErro(corpo, resposta.status);
        throw new ErroP4208(resposta.status, e.code, e.message, e.erros, Number.isFinite(retryAfter) ? retryAfter : null);
    }
    return corpo && typeof corpo === 'object' ? corpo : { data: corpo };
}

export async function carregarContextoConsole08() {
    try {
        const resposta = await fetch(CONSOLE_CONTEXT_URL, {
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { Accept: 'application/json' },
        });
        if (!resposta.ok) return null;
        const corpo = await resposta.json();
        return corpo && typeof corpo === 'object' && 'data' in corpo ? corpo.data : corpo;
    } catch {
        return null;
    }
}

/* -- Dicionários / formatação ---------------------------------------------- */

export function rotuloStatusPedido(status) {
    const chave = String(status ?? '');
    if (Object.prototype.hasOwnProperty.call(STATUS_PEDIDO, chave)) return STATUS_PEDIDO[chave];
    return 'Outro';
}

export function rotuloStatusPublico(status, statusRotulo = null) {
    const chave = String(status ?? '');
    if (!Object.prototype.hasOwnProperty.call(STATUS_PUBLICO, chave)) return null;
    const esperado = STATUS_PUBLICO[chave];
    const aprovados = Object.values(STATUS_PUBLICO);
    if (typeof statusRotulo === 'string' && statusRotulo.trim() === esperado && aprovados.includes(statusRotulo.trim())) {
        return statusRotulo.trim();
    }
    return esperado;
}

export function instrucoesPublicas(lista) {
    if (!Array.isArray(lista)) return [];
    const saida = [];
    for (const item of lista) {
        if (!item || typeof item !== 'object') continue;
        const codigo = String(item.codigo ?? '');
        if (Object.prototype.hasOwnProperty.call(INSTRUCOES_PUBLICAS, codigo)) {
            saida.push({ texto: INSTRUCOES_PUBLICAS[codigo] });
            continue;
        }
        const texto = typeof item.texto === 'string' ? item.texto.trim() : '';
        if (texto) saida.push({ texto });
    }
    return saida;
}

export function eventosPublicos(lista) {
    if (!Array.isArray(lista)) return [];
    return lista
        .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const descricao = typeof item.descricao === 'string' ? item.descricao.trim().slice(0, 240) : '';
            if (!descricao) return null;
            return { descricao, criado_em: item.criado_em ?? null };
        })
        .filter(Boolean)
        .slice(0, 50);
}

export function provasPublicas(lista) {
    if (!Array.isArray(lista)) return [];
    const saida = [];
    for (const item of lista) {
        if (!item || typeof item !== 'object') continue;
        const tipo = String(item.tipo ?? '');
        if (!Object.prototype.hasOwnProperty.call(PROVAS_PUBLICAS, tipo)) continue;
        const url = typeof item.url_assinada === 'string' && item.url_assinada.trim() ? item.url_assinada.trim() : '';
        if (!url) continue;
        saida.push({
            tipo,
            rotulo: PROVAS_PUBLICAS[tipo],
            url_assinada: url,
            criado_em: item.criado_em ?? null,
            expira_em: item.expira_em ?? null,
        });
    }
    return saida;
}

export function rotuloStatusLink(status) {
    return STATUS_LINK[String(status ?? '')] ?? 'Outro';
}

export function rotuloAcaoAuditoriaRastreio(acao) {
    return ACOES_AUDITORIA_RASTREIO[String(acao ?? '')] ?? 'Outro';
}

export function rotuloAtorAuditoriaRastreio(tipo) {
    return ATORES_AUDITORIA_RASTREIO[String(tipo ?? '')] ?? 'Outro';
}

export function formatarDataHoraP4208(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    try {
        const m = /([+-])(\d{2}):?(\d{2})$/.exec(String(iso));
        let fuso = 'UTC';
        let ajustada = d;
        if (m) {
            const minutos = (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
            ajustada = new Date(d.getTime() + minutos * 60000);
            fuso = `UTC${m[1] === '-' ? '−' : '+'}${m[2]}:${m[3]}`;
        }
        const partes = new Intl.DateTimeFormat('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
            timeZone: 'UTC',
        }).formatToParts(ajustada);
        const get = (tipo) => partes.find((p) => p.type === tipo)?.value ?? '';
        return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')} (${fuso})`;
    } catch {
        return '—';
    }
}

/** Hora curta com o mesmo fuso neutro da data completa (para o selo de atualização). */
export function formatarHoraP4208(iso) {
    const completo = formatarDataHoraP4208(iso);
    const m = /^\d{2}\/\d{2}\/\d{4} (\d{2}:\d{2}) \((.+)\)$/.exec(completo);
    return m ? `${m[1]} (${m[2]})` : '—';
}

export function idadeHumana(idadeS) {
    if (typeof idadeS !== 'number' || !Number.isFinite(idadeS) || idadeS < 0) return '—';
    const s = Math.trunc(idadeS);
    if (s < 60) return `há ${s} s`;
    if (s < 3600) return `há ${Math.floor(s / 60)} min`;
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return `há ${h} h ${m} min`;
}

export function formatarCoordenada(valor, casas = 5) {
    const n = Number(valor);
    if (!Number.isFinite(n)) return '—';
    return new Intl.NumberFormat('pt-BR', {
        minimumFractionDigits: casas,
        maximumFractionDigits: casas,
    }).format(n);
}

export function formatarGraus(valor) {
    if (valor === null || typeof valor === 'undefined' || valor === '') return null;
    const n = Number(valor);
    if (!Number.isFinite(n)) return null;
    const arredondado = Math.round(n * 10) / 10;
    return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(arredondado);
}

export function formatarVelocidade(valor) {
    if (valor === null || typeof valor === 'undefined' || valor === '') return null;
    const n = Number(valor);
    if (!Number.isFinite(n)) return null;
    return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(n);
}

export function formatarInteiro(valor) {
    if (typeof valor !== 'number' || !Number.isFinite(valor)) return '—';
    return new Intl.NumberFormat('pt-BR').format(valor);
}

export function detalhesAuditoriaHumanos(detalhes) {
    if (!detalhes || typeof detalhes !== 'object') return [];
    const saida = [];
    for (const [chave, rotulo] of DETALHES_AUDITORIA) {
        if (!Object.prototype.hasOwnProperty.call(detalhes, chave)) continue;
        const valor = detalhes[chave];
        if (valor === null || typeof valor === 'undefined' || valor === '') continue;
        let texto;
        if (typeof valor === 'boolean') texto = valor ? 'Sim' : 'Não';
        else if (chave === 'expira_em') texto = formatarDataHoraP4208(valor);
        else if (chave === 'status') texto = rotuloStatusPedido(valor) === 'Outro' ? 'Outro' : rotuloStatusPedido(valor);
        else if (typeof valor === 'number') texto = formatarInteiro(valor);
        else if (typeof valor === 'string') texto = valor;
        else continue;
        saida.push({ rotulo, valor: texto });
    }
    return saida;
}

/* -- Normalizadores -------------------------------------------------------- */

export function normalizarAoVivoItem(bruto) {
    const d = bruto && typeof bruto === 'object' ? bruto : {};
    const pedido = d.pedido && typeof d.pedido === 'object' ? d.pedido : {};
    const motorista = d.motorista && typeof d.motorista === 'object' ? d.motorista : {};
    const p = d.posicao && typeof d.posicao === 'object' ? d.posicao : null;
    const latitude = p ? Number(p.latitude) : NaN;
    const longitude = p ? Number(p.longitude) : NaN;
    const posicao =
        p && Number.isFinite(latitude) && Number.isFinite(longitude)
            ? {
                  latitude,
                  longitude,
                  direcao_graus: p.direcao_graus === null || typeof p.direcao_graus === 'undefined' ? null : Number(p.direcao_graus),
                  velocidade_kmh: p.velocidade_kmh === null || typeof p.velocidade_kmh === 'undefined' ? null : Number(p.velocidade_kmh),
                  capturada_em: p.capturada_em ?? null,
                  idade_s: Number.isFinite(Number(p.idade_s)) ? Math.max(0, Math.trunc(Number(p.idade_s))) : null,
                  desatualizada: Boolean(p.desatualizada),
              }
            : null;
    const numero = String(pedido.numero ?? '');
    const nomeMotorista = String(motorista.nome ?? '').trim();
    return {
        chave: `${numero || String(pedido.atualizado_em ?? '')}`,
        pedido: {
            numero,
            status: String(pedido.status ?? ''),
            atualizado_em: pedido.atualizado_em ?? null,
        },
        motorista: {
            uuid: String(motorista.uuid ?? ''),
            nome: nomeMotorista || 'Motorista',
        },
        posicao,
        sem_posicao: Boolean(d.sem_posicao) || !posicao,
    };
}

export function normalizarListaAoVivo(corpo) {
    const lista = Array.isArray(corpo?.data) ? corpo.data : Array.isArray(corpo) ? corpo : [];
    const meta = corpo?.meta && typeof corpo.meta === 'object' ? corpo.meta : {};
    return {
        itens: lista.map(normalizarAoVivoItem),
        meta: {
            proximo_cursor: meta.proximo_cursor ?? null,
            gerado_em: meta.gerado_em ?? null,
            janela_s: Number.isFinite(Number(meta.janela_s)) ? Number(meta.janela_s) : null,
            limite: Number.isFinite(Number(meta.limite)) ? Number(meta.limite) : null,
        },
    };
}

export function normalizarPosicao(bruto) {
    const p = bruto && typeof bruto === 'object' ? bruto : {};
    const latitude = Number(p.latitude);
    const longitude = Number(p.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    return {
        latitude,
        longitude,
        direcao_graus: p.direcao_graus === null || typeof p.direcao_graus === 'undefined' ? null : Number(p.direcao_graus),
        velocidade_kmh: p.velocidade_kmh === null || typeof p.velocidade_kmh === 'undefined' ? null : Number(p.velocidade_kmh),
        capturada_em: p.capturada_em ?? null,
    };
}

export function normalizarPosicoes(corpo) {
    const d = corpo?.data && typeof corpo.data === 'object' ? corpo.data : {};
    const pedido = d.pedido && typeof d.pedido === 'object' ? d.pedido : {};
    const lista = Array.isArray(d.posicoes) ? d.posicoes : [];
    const meta = corpo?.meta && typeof corpo.meta === 'object' ? corpo.meta : {};
    return {
        pedido: { numero: String(pedido.numero ?? ''), status: String(pedido.status ?? '') },
        posicoes: lista.map(normalizarPosicao).filter(Boolean),
        meta: {
            proximo_cursor: meta.proximo_cursor ?? null,
            limite: Number.isFinite(Number(meta.limite)) ? Number(meta.limite) : null,
        },
    };
}

export function normalizarLinkItem(bruto) {
    const d = bruto && typeof bruto === 'object' ? bruto : {};
    const status = String(d.status ?? '');
    return {
        id: String(d.id ?? ''),
        numero: String(d.numero ?? ''),
        status: Object.prototype.hasOwnProperty.call(STATUS_LINK, status) ? status : '',
        exigir_pin: Boolean(d.exigir_pin),
        expor_provas: Boolean(d.expor_provas),
        expira_em: d.expira_em ?? null,
        criado_em: d.criado_em ?? null,
        revogado_em: d.revogado_em ?? null,
        consultas: Math.max(0, Math.trunc(Number(d.consultas) || 0)),
        ultima_consulta_em: d.ultima_consulta_em ?? null,
    };
}

export function normalizarLinks(corpo) {
    const lista = Array.isArray(corpo?.data) ? corpo.data : Array.isArray(corpo) ? corpo : [];
    const meta = corpo?.meta && typeof corpo.meta === 'object' ? corpo.meta : {};
    return {
        itens: lista.map(normalizarLinkItem),
        meta: { proximo_cursor: meta.proximo_cursor ?? null, gerado_em: meta.gerado_em ?? null },
    };
}

export function normalizarLinkCriado(corpo) {
    const d = corpo?.data && typeof corpo.data === 'object' ? corpo.data : corpo && typeof corpo === 'object' ? corpo : {};
    return {
        id: String(d.id ?? ''),
        numero: String(d.numero ?? ''),
        url: String(d.url ?? ''),
        token: String(d.token ?? ''),
        expira_em: d.expira_em ?? null,
        exigir_pin: Boolean(d.exigir_pin),
        expor_provas: Boolean(d.expor_provas),
    };
}

export function normalizarAuditoriaRastreio(corpo, metaExtra = null) {
    const lista = Array.isArray(corpo?.data) ? corpo.data : Array.isArray(corpo?.itens) ? corpo.itens : Array.isArray(corpo) ? corpo : [];
    const meta = { ...(corpo?.meta && typeof corpo.meta === 'object' ? corpo.meta : {}), ...(metaExtra && typeof metaExtra === 'object' ? metaExtra : {}) };
    const itens = lista.map((bruto) => {
        const d = bruto && typeof bruto === 'object' ? bruto : {};
        return {
            id: String(d.id ?? ''),
            acao: String(d.acao ?? ''),
            recurso: String(d.recurso ?? ''),
            recurso_id: d.recurso_id ?? null,
            ator_tipo: String(d.ator_tipo ?? ''),
            criado_em: d.criado_em ?? null,
            detalhes_redigidos: d.detalhes_redigidos && typeof d.detalhes_redigidos === 'object' ? d.detalhes_redigidos : {},
        };
    });
    return {
        itens,
        total: Number.isFinite(Number(meta.total)) ? Number(meta.total) : itens.length,
        proximo_cursor: meta.proximo_cursor ?? null,
    };
}

/* -- API ------------------------------------------------------------------- */

export function montarQuery08(params) {
    const busca = new URLSearchParams();
    for (const [chave, valor] of Object.entries(params ?? {})) {
        if (valor === null || typeof valor === 'undefined' || valor === '') continue;
        if (chave === 'status' && valor === 'todos') continue;
        busca.set(chave, String(valor));
    }
    const qs = busca.toString();
    return qs ? `?${qs}` : '';
}

export async function carregarAoVivo({ status = 'todos', motorista = '', desde = '', ate = '', limite = null, cursor = null } = {}, ctx = null) {
    const params = {};
    if (status && status !== 'todos') params.status = status;
    if (motorista) params.motorista = motorista;
    if (desde) params.desde = desde;
    if (ate) params.ate = ate;
    if (limite) params.limite = limite;
    if (cursor) params.cursor = cursor;
    const corpo = await requisitar08(`${P4208_BFF_BASE}/live${montarQuery08(params)}`, { ctx });
    return normalizarListaAoVivo(corpo);
}

export async function carregarPosicoes(pedido, { desde = '', ate = '', limite = null, cursor = null } = {}, ctx = null) {
    const params = {};
    if (desde) params.desde = desde;
    if (ate) params.ate = ate;
    if (limite) params.limite = limite;
    if (cursor) params.cursor = cursor;
    const corpo = await requisitar08(`${P4208_BFF_BASE}/live/${encodeURIComponent(pedido)}/posicoes${montarQuery08(params)}`, { ctx });
    return normalizarPosicoes(corpo);
}

export function montarCorpoLink({ validade_minutos = 1440, exigir_pin = false, pin = '', expor_provas = false } = {}) {
    const corpo = {
        validade_minutos: Number(validade_minutos),
        exigir_pin: Boolean(exigir_pin),
        expor_provas: Boolean(expor_provas),
    };
    if (corpo.exigir_pin) corpo.pin = String(pin ?? '');
    return corpo;
}

export async function criarLinkRastreio(pedido, opcoes, ctx = null) {
    const corpo = montarCorpoLink(opcoes);
    const resposta = await requisitar08(`${P4208_BFF_BASE}/pedidos/${encodeURIComponent(pedido)}/links`, {
        method: 'POST',
        body: corpo,
        ctx,
    });
    return normalizarLinkCriado(resposta);
}

export async function carregarLinks({ status = 'todos', pedido = '', limite = null, cursor = null } = {}, ctx = null) {
    const params = {};
    if (status && status !== 'todos') params.status = status;
    if (pedido) params.pedido = pedido;
    if (limite) params.limite = limite;
    if (cursor) params.cursor = cursor;
    const corpo = await requisitar08(`${P4208_BFF_BASE}/links${montarQuery08(params)}`, { ctx });
    return normalizarLinks(corpo);
}

export async function revogarLinkRastreio(id, ctx = null) {
    await requisitar08(`${P4208_BFF_BASE}/links/${encodeURIComponent(id)}`, { method: 'DELETE', ctx });
    return { revogado: true };
}

export async function carregarAuditoriaRastreio({ limite = LIMITE_AUDITORIA_PADRAO, cursor = null } = {}, ctx = null) {
    const params = { limite };
    if (cursor) params.cursor = cursor;
    const corpo = await requisitar08(`${P4208_BFF_BASE}/auditoria${montarQuery08(params)}`, { ctx });
    return normalizarAuditoriaRastreio(corpo);
}

/* -- Erros PT-BR (nunca `error`/`codigo`/`erros` crus na tela) ------------- */

function mensagemPorStatusComum(status) {
    if (status === 401) return MENSAGENS.sessao;
    if (status === 429) return MENSAGENS.muitasTentativas;
    if (status === 400 || status === 413 || status === 415) return MENSAGENS.envio;
    if (status >= 500 || status === 0) return MENSAGENS.servidor;
    return 'Não foi possível concluir a operação.';
}

export function mensagemErroJanela(desde, ate, message) {
    const a = desde ? new Date(desde) : null;
    const b = ate ? new Date(ate) : null;
    if (a && b && !Number.isNaN(a.getTime()) && !Number.isNaN(b.getTime()) && a.getTime() > b.getTime()) {
        return 'A data inicial não pode ser posterior à final.';
    }
    if (typeof message === 'string' && /posterior|inicial.*final|maior que.*final/i.test(message)) {
        return 'A data inicial não pode ser posterior à final.';
    }
    return 'O período máximo é de 24 horas.';
}

export function mensagemErroAoVivo(erro, { desde = '', ate = '', origem = 'lista' } = {}) {
    const e = erroNormalizado(erro);
    if (e.status === 401) return MENSAGENS.sessao;
    if (e.status === 403) return MENSAGENS.leitura;
    if (e.status === 404) {
        if (e.code === 'modulo_desativado') return MENSAGENS.s12Titulo;
        if (origem === 'posicoes') return 'Pedido não encontrado.';
        return 'Recurso não encontrado.';
    }
    if (e.status === 422) {
        if (e.code === 'janela_invalida') return mensagemErroJanela(desde, ate, e.message);
        if (e.code === 'cursor_invalido') return 'Não foi possível carregar mais resultados. Recarregue a lista.';
        if (e.code === 'filtro_invalido') return 'Revise os filtros informados e tente novamente.';
        return 'Revise os dados informados e tente novamente.';
    }
    if (e.status >= 500 || e.status === 0) {
        if (origem === 'posicoes') return 'Não foi possível carregar as posições.';
        return 'Não foi possível carregar a operação ao vivo.';
    }
    return mensagemPorStatusComum(e.status);
}

export function mensagemErroLinks(erro) {
    const e = erroNormalizado(erro);
    if (e.status === 401) return MENSAGENS.sessao;
    if (e.status === 403) return MENSAGENS.leitura;
    if (e.status === 422) return 'Revise os filtros informados e tente novamente.';
    if (e.status >= 500 || e.status === 0) return 'Não foi possível carregar os links de rastreio.';
    return mensagemPorStatusComum(e.status);
}

export function mensagemErroAuditoriaRastreio(erro) {
    const e = erroNormalizado(erro);
    if (e.status === 401) return MENSAGENS.sessao;
    if (e.status === 403) return MENSAGENS.leitura;
    if (e.status === 422) return 'Não foi possível carregar as alterações recentes. Revise os dados informados.';
    if (e.status >= 500 || e.status === 0) return 'Não foi possível carregar as alterações recentes.';
    return mensagemPorStatusComum(e.status);
}

export function errosCampoLink(erros) {
    const fonte = erros && typeof erros === 'object' ? erros : {};
    const saida = {};
    for (const [campo, bruto] of Object.entries(fonte)) {
        const msg = String(bruto ?? '');
        if (campo === 'pin') saida.pin = 'O PIN deve ter exatamente 6 dígitos.';
        else if (campo === 'validade_minutos') saida.validade_minutos = 'Escolha uma validade entre 15 minutos e 7 dias.';
        else if (campo === 'exigir_pin') saida.exigir_pin = 'Informe se o link deve exigir PIN.';
        else if (campo === 'expor_provas') saida.expor_provas = 'A exposição de comprovantes não está habilitada.';
        else if (campo) saida[campo] = /desconhecid|extra/i.test(msg) ? 'Campo não reconhecido.' : 'Revise este campo.';
    }
    return saida;
}

export function mensagemErroCriarLink(erro) {
    const e = erroNormalizado(erro);
    if (e.status === 401) return MENSAGENS.sessao;
    if (e.status === 403) return MENSAGENS.criarLink;
    if (e.status === 404) return 'Pedido não encontrado.';
    if (e.status === 409) {
        if (e.code === 'pedido_fora_de_rota') return 'O pedido saiu de rota e não pode mais receber um link.';
        if (e.code === 'limite_de_links') {
            if (/organiza/i.test(String(e.message ?? ''))) {
                return 'A organização atingiu o limite de links ativos. Revogue links antigos.';
            }
            return 'Este pedido já tem 3 links ativos. Revogue um link antes de criar outro.';
        }
        return 'O pedido mudou enquanto você criava o link. Recarregue a lista.';
    }
    if (e.status === 422) {
        if (e.code === 'provas_desabilitadas') return 'A exposição de comprovantes não está habilitada.';
        const campos = errosCampoLink(e.erros);
        if (Object.keys(campos).length > 0) return 'Não foi possível criar o link. Corrija os campos destacados.';
        return 'Revise os dados informados e tente novamente.';
    }
    return mensagemPorStatusComum(e.status);
}

export function mensagemErroRevogarLink(erro) {
    const e = erroNormalizado(erro);
    if (e.status === 401) return MENSAGENS.sessao;
    if (e.status === 403) return MENSAGENS.revogarLink;
    if (e.status === 404) return 'Link não encontrado.';
    return mensagemPorStatusComum(e.status);
}

/** Extrai o Retry-After (segundos) para exibir "Tentar novamente em N s". */
export function segundosRetryAfter(erro) {
    const n = Number(erro?.retryAfter);
    return Number.isFinite(n) && n >= 1 ? Math.trunc(n) : null;
}
