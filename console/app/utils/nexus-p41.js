/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P4.1 UI/F2). */
/**
 * Cliente e normalizadores dos 7 complementos P4.1 no console.
 * Fala SOMENTE com o BFF same-origin (`/api/v1/expedicao-bff/**`) e com o
 * contexto do console (`/api/v1/expedicao/console/context`) — contrato
 * `p4.1.2` (rotas F1 + F2). Nenhuma chave/segredo de mapa é lida ou enviada
 * pelo browser; a UI só renderiza o envelope do servidor (regra zero no cliente).
 */

export const P41_BASE = '/api/v1/expedicao-bff';
export const CONSOLE_CONTEXT_URL = '/api/v1/expedicao/console/context';

export const LIMITE_SELECAO = 200;

export const LINHAS_DO_CAIXA = [
    { chave: 'dinheiro_em_especie_contado', campo: 'dinheiro_em_especie_contado_cents', rotulo: 'Dinheiro em espécie contado', ajuda: 'Valor em dinheiro físico conferido no caixa.' },
    { chave: 'comprovantes_de_pix', campo: 'comprovantes_de_pix_cents', rotulo: 'Comprovantes de PIX', ajuda: 'Soma dos comprovantes de PIX recebidos.' },
    { chave: 'canhotos_de_cartao', campo: 'canhotos_de_cartao_cents', rotulo: 'Canhotos de cartão (débito/crédito)', ajuda: 'Soma dos canhotos de cartão.' },
    { chave: 'cheques_recebidos', campo: 'cheques_recebidos_cents', rotulo: 'Cheques recebidos', ajuda: 'Valor dos cheques recebidos.' },
    { chave: 'boletos_entregues_assinados', campo: 'boletos_entregues_assinados_cents', rotulo: 'Boletos entregues / assinados', ajuda: 'Valor dos boletos entregues e assinados.' },
    { chave: 'vale_ao_motorista', campo: 'vale_ao_motorista_cents', rotulo: 'Vale ao motorista (adiantamento)', ajuda: 'Adiantamentos feitos ao motorista.' },
    { chave: 'combustivel_pedagio', campo: 'combustivel_pedagio_cents', rotulo: 'Combustível / pedágio', ajuda: 'Gastos comprovados de combustível e pedágio.' },
    { chave: 'outras_despesas_autorizadas_viagem', campo: 'outras_despesas_autorizadas_viagem_cents', rotulo: 'Outras despesas autorizadas de viagem', ajuda: 'Outras despesas autorizadas para a viagem.' },
];

const FONTES = {
    google_maps: 'Google Maps',
    cnefe: 'CNEFE',
    receita: 'Receita',
    openstreetmap: 'OpenStreetMap',
    openfreemap: 'OpenFreeMap',
};

const PRECISOES = {
    porta: 'Porta',
    pino_rua: 'Pino de rua',
    pino_bairro: 'Pino de bairro',
    pino_cidade: 'Pino de cidade',
    pino_aproximado: 'Pino aproximado',
    pino_confirmado: 'Pino confirmado',
};

const ESTADOS_AVISO = {
    na_fila: 'Na fila',
    enviado: 'Enviado',
    falhou: 'Falhou',
};

export function labelFonte(valor) {
    return FONTES[valor] ?? (valor ? String(valor) : 'OpenStreetMap');
}

export function labelPrecisao(valor) {
    return PRECISOES[valor] ?? 'Pino aproximado';
}

export function labelEstadoAviso(valor) {
    return ESTADOS_AVISO[valor] ?? 'Na fila';
}

/** Caminho same-origin seguro (rejeita //host, URL absoluta, barra invertida e controle). */
export function caminhoSeguro(url) {
    if (typeof url !== 'string' || !url.startsWith('/') || url.startsWith('//')) return null;
    if (/[\\\u0000-\u001f]/.test(url)) return null;
    return url;
}

export function formatarCentavos(cents) {
    if (typeof cents !== 'number' || !Number.isFinite(cents)) return '—';
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
}

/** Texto do campo em reais para centavos (o que não é número vira NaN; servidor valida). */
export function paraCentavos(texto) {
    const bruto = String(texto ?? '').trim();
    if (!bruto) return 0;
    const limpo = bruto.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
    if (!limpo || limpo === '-' || limpo === '.') return NaN;
    const n = Number(limpo);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
}

/** Parser estrito de valor BRL para confirmação de recebimento (sem vírgula/ponto ambíguos). */
export function paraCentavosConfirmacao(texto) {
    const bruto = String(texto ?? '')
        .trim()
        .replace(/^R\$\s*/i, '');
    if (!bruto) return NaN;
    if (!/^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?$/.test(bruto)) return NaN;
    const [reais, centavos = ''] = bruto.replace(/\./g, '').split(',');
    const cents = Number(reais) * 100 + Number((centavos + '00').slice(0, 2));
    return Number.isSafeInteger(cents) && cents > 0 ? cents : NaN;
}

export function centavosParaTexto(cents) {
    if (typeof cents !== 'number' || !Number.isFinite(cents)) return '0,00';
    return (cents / 100).toFixed(2).replace('.', ',');
}

export function formatarDataHora(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(d);
}

export function formatarQuantidade(valor) {
    if (typeof valor !== 'number' || !Number.isFinite(valor)) return '—';
    return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }).format(valor);
}

function extrairData(corpo) {
    if (corpo && typeof corpo === 'object' && 'data' in corpo) return corpo.data;
    return corpo;
}

function mensagemErro(corpo, status) {
    const erro = corpo && typeof corpo === 'object' ? corpo.error ?? corpo : null;
    if (erro && typeof erro === 'object') {
        return {
            status,
            code: erro.code ?? erro.tipo ?? 'erro',
            message: erro.message ?? erro.mensagem ?? 'Não foi possível concluir a operação.',
            details: erro.details ?? erro.detalhes ?? null,
        };
    }
    return {
        status,
        code: status === 403 ? 'forbidden_role' : status === 404 ? 'not_found' : status === 409 ? 'state_conflict' : status === 422 ? 'validation_failed' : 'erro',
        message: typeof erro === 'string' ? erro : 'Não foi possível concluir a operação.',
        details: null,
    };
}

export class ErroP41 extends Error {
    constructor(status, code, message, details = null) {
        super(message);
        this.name = 'ErroP41';
        this.status = status;
        this.code = code;
        this.details = details;
    }
}

export async function carregarContextoConsole() {
    try {
        const resposta = await fetch(CONSOLE_CONTEXT_URL, {
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { Accept: 'application/json' },
        });
        if (!resposta.ok) return null;
        const corpo = await resposta.json();
        return extrairData(corpo) ?? {};
    } catch {
        return null;
    }
}

export function limparContextoCache() {
    // sem cache local: cada painel relê o contexto/CSRF do servidor
}

function csrfDeContexto(ctx) {
    const direto = typeof window !== 'undefined' ? window.__NEXUS_CONTEXT__ : null;
    return ctx?.csrf_token ?? ctx?.csrfToken ?? direto?.csrf_token ?? direto?.csrfToken ?? null;
}

function gerarIdempotencyKey() {
    try {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    } catch {
        // fallback abaixo
    }
    return `p41-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export async function requisitar(caminho, { method = 'GET', body = null, idempotencyKey = null, ctx = null, returnEnvelope = false } = {}) {
    const url = caminhoSeguro(caminho);
    if (!url) throw new ErroP41(400, 'invalid_path', 'Caminho inválido.');
    const headers = { Accept: 'application/json' };
    const opcoes = { method, credentials: 'same-origin', cache: 'no-store', headers };
    if (body !== null && method !== 'GET') {
        headers['Content-Type'] = 'application/json';
        opcoes.body = JSON.stringify(body);
        const token = csrfDeContexto(ctx);
        if (token) headers['X-CSRF-Token'] = token;
        headers['Idempotency-Key'] = idempotencyKey || gerarIdempotencyKey();
    }
    let resposta;
    try {
        resposta = await fetch(url, opcoes);
    } catch {
        throw new ErroP41(503, 'unavailable', 'Não foi possível falar com o servidor agora. Tente novamente em instantes.');
    }
    let corpo = null;
    try {
        corpo = await resposta.json();
    } catch {
        corpo = null;
    }
    if (!resposta.ok) {
        const erro = mensagemErro(corpo, resposta.status);
        throw new ErroP41(erro.status, erro.code, erro.message, erro.details);
    }
    const data = extrairData(corpo);
    if (returnEnvelope) return { data, meta: corpo && typeof corpo === 'object' ? corpo.meta ?? null : null };
    return data;
}

function vazioSeNull(valor) {
    return valor && typeof valor === 'object' ? valor : null;
}

export function normalizarSelecao(bruto) {
    const d = vazioSeNull(bruto) ?? {};
    return { selecionados: Number(d.selecionados) || 0, limite: Number(d.limite) || LIMITE_SELECAO };
}

export function normalizarSeparacao(bruto) {
    const d = vazioSeNull(bruto) ?? {};
    return {
        total: Number(d.total) || 0,
        conferidos: Number(d.conferidos) || 0,
        a_separar: Number(d.a_separar) || 0,
        itens: Array.isArray(d.itens) ? d.itens : [],
    };
}

export function normalizarPublicacao(bruto) {
    const d = vazioSeNull(bruto);
    if (!d) return null;
    const gate = vazioSeNull(d.gate) ?? { liberado: false, pendencias: [] };
    const aviso = vazioSeNull(d.aviso_whatsapp);
    return {
        status: d.status ?? null,
        versao: typeof d.versao === 'number' ? d.versao : 0,
        primeira_publicacao: Boolean(d.primeira_publicacao),
        gate: { liberado: Boolean(gate.liberado), pendencias: Array.isArray(gate.pendencias) ? gate.pendencias : [] },
        aviso_whatsapp: aviso
            ? {
                  primeira_publicacao: Boolean(aviso.primeira_publicacao),
                  estado: aviso.estado ?? 'na_fila',
                  motivo: aviso.motivo ?? null,
              }
            : null,
    };
}

export function normalizarEndereco(bruto) {
    const d = vazioSeNull(bruto);
    if (!d) return null;
    const mapa = vazioSeNull(d.mapa) ?? {};
    return {
        endereco: d.endereco ?? '',
        latitude: typeof d.latitude === 'number' ? d.latitude : null,
        longitude: typeof d.longitude === 'number' ? d.longitude : null,
        fonte: d.fonte ?? 'openstreetmap',
        precisao: d.precisao ?? 'pino_aproximado',
        mapa: {
            provedor: mapa.provedor ?? 'osm',
            degradado: Boolean(mapa.degradado),
            motivo_degradacao: mapa.motivo_degradacao ?? null,
            atribuicao: mapa.atribuicao ?? '© OpenStreetMap contributors',
            mapa_url: mapa.mapa_url ?? null,
        },
        entrada_confirmada_em: d.entrada_confirmada_em ?? null,
        entrada_confirmada_por: d.entrada_confirmada_por ?? null,
        recuperacao: vazioSeNull(d.recuperacao),
    };
}

export function normalizarEnderecos(bruto) {
    const d = vazioSeNull(bruto) ?? {};
    const itens = Array.isArray(d.itens) ? d.itens : [];
    return {
        total: Number(d.total) || itens.length,
        itens: itens
            .filter((item) => item && typeof item === 'object')
            .map((item) => ({
                destination_id: item.destination_id ?? '',
                order_ids: Array.isArray(item.order_ids) ? item.order_ids : [],
                endereco: normalizarEndereco(item.endereco),
            }))
            .filter((item) => item.endereco),
    };
}

export function normalizarPedidoComercial(bruto) {
    const d = vazioSeNull(bruto);
    if (!d) return null;
    return {
        numero: d.numero ?? '',
        itens: Array.isArray(d.itens) ? d.itens : [],
        total_cents: typeof d.total_cents === 'number' ? d.total_cents : 0,
        moeda: d.moeda ?? 'BRL',
        condicao_pagamento: d.condicao_pagamento ?? null,
        situacao_fiscal: d.situacao_fiscal ?? null,
        documento_fiscal_url: d.documento_fiscal_url ?? null,
        pedido_url: d.pedido_url ?? null,
        reconferir: vazioSeNull(d.reconferir),
    };
}

export function normalizarFechamento(bruto) {
    const d = vazioSeNull(bruto);
    if (!d) return null;
    return {
        conferido_em: d.conferido_em ?? null,
        conferido_por: d.conferido_por ?? null,
        conciliado_em: d.conciliado_em ?? null,
        conciliado_por: d.conciliado_por ?? null,
        conferente_caixa: d.conferente_caixa ?? null,
        observacao: d.observacao ?? null,
        pedidos: Array.isArray(d.pedidos) ? d.pedidos : [],
        linhas: vazioSeNull(d.linhas) ?? {},
        totais: vazioSeNull(d.totais),
        pdfs: vazioSeNull(d.pdfs) ?? { romaneio_url: null, fechamento_url: null },
    };
}

export function normalizarTimeline(bruto) {
    return Array.isArray(bruto) ? bruto.filter((e) => e && typeof e === 'object') : [];
}

export function normalizarConciliacao(bruto) {
    const d = vazioSeNull(bruto);
    if (!d) return null;
    return {
        ja_conciliada: Boolean(d.ja_conciliada),
        baixados: Number(d.baixados) || 0,
        em_aberto: Number(d.em_aberto) || 0,
        total_baixado_cents: Number(d.total_baixado_cents) || 0,
        linhas: Array.isArray(d.linhas) ? d.linhas : [],
    };
}

function erroResumido(erro) {
    return {
        status: Number(erro?.status) || 0,
        code: erro?.code ?? 'erro',
        message: erro?.message ?? 'Não foi possível carregar este bloco agora.',
        details: erro?.details ?? null,
    };
}

async function buscarBloco(promessa) {
    try {
        return { ok: true, valor: await promessa };
    } catch (erro) {
        return { ok: false, erro: erroResumido(erro) };
    }
}

/**
 * Complementos da carga/rota (rotas F1/F2 do BFF, contrato p4.1.2).
 * Cada bloco carrega de forma independente: uma falha em um bloco não apaga
 * os demais; só quando todos falham o painel mostra erro global.
 */
export async function buscarCargaComplementos({ id, ctx = null }) {
    const alvo = encodeURIComponent(String(id ?? ''));
    const [selecao, separacao, publicacao, enderecos, fechamento, timeline] = await Promise.all([
        buscarBloco(requisitar(`${P41_BASE}/cargas/${alvo}/selecao`, { ctx })),
        buscarBloco(requisitar(`${P41_BASE}/cargas/${alvo}/separacao`, { ctx })),
        buscarBloco(requisitar(`${P41_BASE}/cargas/${alvo}/publicacao`, { ctx })),
        buscarBloco(requisitar(`${P41_BASE}/cargas/${alvo}/enderecos`, { ctx })),
        buscarBloco(requisitar(`${P41_BASE}/cargas/${alvo}/fechamento`, { ctx })),
        buscarBloco(requisitar(`${P41_BASE}/cargas/${alvo}/timeline`, { ctx })),
    ]);
    const todos = [selecao, separacao, publicacao, enderecos, fechamento, timeline];
    if (todos.every((b) => !b.ok)) throw new ErroP41(selecao.erro.status, selecao.erro.code, selecao.erro.message, selecao.erro.details ?? null);
    const erros = {};
    if (!selecao.ok) erros.selecao = selecao.erro;
    if (!separacao.ok) erros.separacao = separacao.erro;
    if (!publicacao.ok) erros.publicacao = publicacao.erro;
    if (!enderecos.ok) erros.enderecos = enderecos.erro;
    if (!fechamento.ok) erros.fechamento = fechamento.erro;
    if (!timeline.ok) erros.timeline = timeline.erro;
    return {
        selecao: selecao.ok ? normalizarSelecao(selecao.valor) : null,
        separacao: separacao.ok ? normalizarSeparacao(separacao.valor) : null,
        publicacao: publicacao.ok ? normalizarPublicacao(publicacao.valor) : null,
        enderecos: enderecos.ok ? normalizarEnderecos(enderecos.valor) : null,
        fechamento: fechamento.ok ? normalizarFechamento(fechamento.valor) : null,
        timeline: timeline.ok ? normalizarTimeline(timeline.valor) : [],
        erros,
    };
}

/**
 * Complementos do pedido: pedido comercial/fiscal + endereço da parada da
 * carga (quando a carga é conhecida no detalhe do pedido) + timeline da carga.
 */
export async function buscarPedidoComplementos({ orderId, cargaId = null, ctx = null }) {
    const pedidoAlvo = encodeURIComponent(String(orderId ?? ''));
    const cargaAlvo = cargaId ? encodeURIComponent(String(cargaId)) : null;
    const [pedido, enderecos, timeline] = await Promise.all([
        buscarBloco(requisitar(`${P41_BASE}/orders/${pedidoAlvo}/comercial-fiscal`, { ctx })),
        cargaAlvo ? buscarBloco(requisitar(`${P41_BASE}/cargas/${cargaAlvo}/enderecos`, { ctx })) : Promise.resolve({ ok: true, valor: null }),
        cargaAlvo ? buscarBloco(requisitar(`${P41_BASE}/cargas/${cargaAlvo}/timeline`, { ctx })) : Promise.resolve({ ok: true, valor: [] }),
    ]);
    const nenhumPedido = !pedido.ok && !enderecos.ok && !timeline.ok;
    if (nenhumPedido) throw new ErroP41(pedido.erro.status, pedido.erro.code, pedido.erro.message, pedido.erro.details ?? null);
    const erros = {};
    if (!pedido.ok) erros.pedido = pedido.erro;
    if (!enderecos.ok) erros.endereco = enderecos.erro;
    if (!timeline.ok) erros.timeline = timeline.erro;
    let endereco = null;
    let semCarga = !cargaAlvo;
    if (enderecos.ok && enderecos.valor) {
        const lista = normalizarEnderecos(enderecos.valor);
        const parada = lista.itens.find((item) => item.order_ids.includes(String(orderId)));
        endereco = parada?.endereco ?? null;
        semCarga = false;
    }
    return {
        pedido: pedido.ok ? normalizarPedidoComercial(pedido.valor) : null,
        endereco,
        semCarga,
        timeline: timeline.ok ? normalizarTimeline(timeline.valor) : [],
        erros,
    };
}

export async function acaoSeparacao({ id, body, ctx }) {
    return requisitar(`${P41_BASE}/cargas/${encodeURIComponent(String(id))}/separacao`, { method: 'POST', body, ctx, returnEnvelope: true });
}

export async function publicarCarga({ id, versao, ctx }) {
    return requisitar(`${P41_BASE}/cargas/${encodeURIComponent(String(id))}/publicar`, { method: 'POST', body: { versao }, ctx, returnEnvelope: true });
}

export async function salvarFechamentoApi({ id, body, ctx }) {
    return requisitar(`${P41_BASE}/cargas/${encodeURIComponent(String(id))}/fechamento`, { method: 'PUT', body, ctx });
}

export async function conciliarCargaApi({ id, confirmacoes = [], ctx }) {
    return requisitar(`${P41_BASE}/cargas/${encodeURIComponent(String(id))}/conciliar`, {
        method: 'POST',
        body: { confirmacoes },
        ctx,
    });
}
