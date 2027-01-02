/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (P4.3 Fase 1 — Pedidos comercial no console). */
/**
 * Contrato de leitura da tela Pedidos (comercial) no console novo:
 *   GET /api/v1/expedicao-bff/commercial-orders        → lista com filtros
 *   GET /api/v1/expedicao-bff/commercial-orders/{id}   → detalhe
 *
 * O servidor é a autoridade: filtros, período no fuso de São Paulo, teto de
 * 200 pedidos, total exato e nome exibido do contato (fantasia primeiro) vêm
 * prontos do BFF. Aqui só montamos a query (allowlist), validamos o básico
 * antes de chamar e formatamos para leitura — nada de regra recalculada.
 * GET same-origin, sem CSRF e sem segredo no bundle.
 */

export const PEDIDOS_BFF_BASE = '/api/v1/expedicao-bff/commercial-orders';
export const PEDIDOS_LIMITE = 200;
export const PEDIDOS_POR_PAGINA = 50;
export const PEDIDOS_POR_PAGINA_MAX = 100;
export const CONTRATO_PEDIDOS = 'p43-v1';
export const TITULO_TELA = 'Pedidos';
export const SUBTITULO_TELA = 'Pedidos comerciais da organização (somente leitura).';
export const AVISO_RECORTE =
    'O limite por consulta é de 200 pedidos. Refine os filtros para ver os demais.';

export const STATUS_PEDIDO = [
    'rascunho',
    'em_analise',
    'aprovado',
    'faturado',
    'concluido',
    'expedido',
    'entregue',
    'cancelado',
];

export const ORIGENS_PEDIDO = ['ia', 'vendedor', 'whatsapp', 'b2b'];

export const ROTULOS_STATUS = {
    rascunho: 'Em orçamento',
    em_analise: 'Em análise',
    aprovado: 'Aprovado',
    faturado: 'Faturado',
    concluido: 'Em aberto',
    expedido: 'Expedido',
    entregue: 'Entregue',
    cancelado: 'Cancelado',
};

export const ROTULOS_ORIGEM = {
    ia: 'IA',
    vendedor: 'Vendedor',
    whatsapp: 'WhatsApp',
    b2b: 'B2B',
};

// Rótulos canônicos de forma_pagamento (lib/comercial/pedido-fiscal.ts do Nexus).
export const ROTULOS_FORMA_PAGAMENTO = {
    a_vista: 'À vista',
    agendado_30: 'Agendado — 30 dias',
    agendado_45: 'Agendado — 45 dias',
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIA_RE = /^\d{4}-\d{2}-\d{2}$/;
export const FUSO_PADRAO = 'America/Sao_Paulo';

export class ErroPedidos extends Error {
    constructor(status, code, message) {
        super(message);
        this.name = 'ErroPedidos';
        this.status = status;
        this.code = code;
    }
}

export function caminhoSeguro(url) {
    if (typeof url !== 'string' || !url.startsWith('/') || url.startsWith('//')) return null;
    if (url.includes('\\')) return null;
    for (let i = 0; i < url.length; i += 1) {
        if (url.charCodeAt(i) < 0x20) return null;
    }
    return url;
}

export function uuidValido(valor) {
    return typeof valor === 'string' && UUID_RE.test(valor.trim());
}

export function textoDeFiltro(valor, max = 120) {
    return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

export function dataValidaDia(valor) {
    const bruto = textoDeFiltro(valor, 10);
    if (bruto === '') return true;
    if (!DIA_RE.test(bruto)) return false;
    const [ano, mes, dia] = bruto.split('-').map((n) => Number(n));
    const d = new Date(Date.UTC(ano, mes - 1, dia));
    return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

/**
 * Validação local de forma (o servidor continua sendo a autoridade). Devolve a
 * primeira mensagem de erro em PT-BR ou `null` quando os filtros estão válidos.
 */
export function validarFiltrosPedidos(filtros = {}) {
    const status = textoDeFiltro(filtros?.status, 30);
    if (status !== '' && !STATUS_PEDIDO.includes(status)) return 'Status inválido.';
    const origem = textoDeFiltro(filtros?.origem, 30);
    if (origem !== '' && !ORIGENS_PEDIDO.includes(origem)) return 'Origem inválida.';
    const uf = textoDeFiltro(filtros?.uf, 2);
    if (uf !== '' && !/^[A-Za-z]{2}$/.test(uf)) return 'UF inválida. Use duas letras.';
    const de = textoDeFiltro(filtros?.de, 10);
    const ate = textoDeFiltro(filtros?.ate, 10);
    if (!dataValidaDia(de)) return 'Data inicial inválida. Use o formato AAAA-MM-DD.';
    if (!dataValidaDia(ate)) return 'Data final inválida. Use o formato AAAA-MM-DD.';
    if (de !== '' && ate !== '' && de > ate) return 'A data inicial não pode ser depois da data final.';
    return null;
}

/**
 * Monta a query string da lista só com os campos da allowlist e valores
 * não vazios. `vendedor` só aceita UUID (usuário do CRM), como o BFF; valor
 * não-UUID é descartado (busca por nome do emissor Mercos fica para a Fase 2).
 */
export function montarQueryPedidos(filtros = {}) {
    const params = new URLSearchParams();
    const status = textoDeFiltro(filtros?.status, 30);
    if (status !== '' && STATUS_PEDIDO.includes(status)) params.set('status', status);
    const origem = textoDeFiltro(filtros?.origem, 30);
    if (origem !== '' && ORIGENS_PEDIDO.includes(origem)) params.set('origem', origem);
    const vendedor = textoDeFiltro(filtros?.vendedor, 120);
    if (uuidValido(vendedor)) params.set('vendedor', vendedor);
    const cidade = textoDeFiltro(filtros?.cidade, 120);
    if (cidade !== '') params.set('cidade', cidade);
    const uf = textoDeFiltro(filtros?.uf, 2).toUpperCase();
    if (/^[A-Z]{2}$/.test(uf)) params.set('uf', uf);
    if (filtros?.semCidade === true) params.set('sem_cidade', '1');
    const de = textoDeFiltro(filtros?.de, 10);
    if (DIA_RE.test(de)) params.set('de', de);
    const ate = textoDeFiltro(filtros?.ate, 10);
    if (DIA_RE.test(ate)) params.set('ate', ate);
    const pagina = Number(filtros?.pagina);
    if (Number.isInteger(pagina) && pagina >= 1) params.set('pagina', String(pagina));
    const porPagina = Number(filtros?.porPagina);
    if (Number.isInteger(porPagina) && porPagina >= 1 && porPagina <= PEDIDOS_POR_PAGINA_MAX) {
        params.set('por_pagina', String(porPagina));
    }
    const qs = params.toString();
    return qs === '' ? '' : `?${qs}`;
}

function numeroSeguro(valor, padrao = 0) {
    const n = Number(valor);
    return Number.isFinite(n) ? n : padrao;
}

/** O fuso existe no runtime? (mesma checagem de lib/tempo/fusos.ts do Nexus) */
export function fusoValido(fuso) {
    if (typeof fuso !== 'string' || fuso.trim() === '') return false;
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: fuso.trim() }).format(new Date());
        return true;
    } catch {
        return false;
    }
}

/** Fuso utilizável: o informado (se válido) ou o padrão da organização (SP). */
export function fusoOuPadrao(fuso) {
    return fusoValido(fuso) ? fuso.trim() : FUSO_PADRAO;
}

/**
 * Campos numéricos da data civil no fuso pedido. Não depende do fuso do
 * runtime/navegador e não lança: instante inválido devolve `null`.
 */
export function partesNoFuso(instante, fuso = FUSO_PADRAO) {
    if (instante === null || instante === undefined || instante === '') return null;
    const d = instante instanceof Date ? instante : new Date(instante);
    if (Number.isNaN(d.getTime())) return null;
    try {
        const partes = new Intl.DateTimeFormat('en-US', {
            timeZone: fusoOuPadrao(fuso),
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
        }).formatToParts(d);
        const valor = (tipo) => {
            const achado = partes.find((parte) => parte.type === tipo);
            return achado ? Number(achado.value) : NaN;
        };
        const ano = valor('year');
        const mes = valor('month');
        const dia = valor('day');
        if (!Number.isFinite(ano) || !Number.isFinite(mes) || !Number.isFinite(dia)) return null;
        return { ano, mes, dia, hora: valor('hour'), minuto: valor('minute') };
    } catch {
        return null;
    }
}

const doisDigitos = (n) => String(n).padStart(2, '0');

/**
 * Chave do dia civil `AAAA-MM-DD` do instante no fuso informado (default SP).
 * `created_at` ausente/inválido → string vazia (grupo "Sem data"), nunca lança.
 */
export function chaveDoDia(instante, fuso = FUSO_PADRAO) {
    const p = partesNoFuso(instante, fuso);
    if (!p) return '';
    return `${p.ano}-${doisDigitos(p.mes)}-${doisDigitos(p.dia)}`;
}

/** Dia civil anterior `AAAA-MM-DD` (subtração de calendário em UTC, imune a DST). */
export function chaveAnterior(chave) {
    if (typeof chave !== 'string' || !DIA_RE.test(chave)) return '';
    const [ano, mes, dia] = chave.split('-').map((n) => Number(n));
    const d = new Date(Date.UTC(ano, mes - 1, dia - 1));
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getUTCFullYear()}-${doisDigitos(d.getUTCMonth() + 1)}-${doisDigitos(d.getUTCDate())}`;
}

/** Rótulo longo do grupo (≥768 px): Hoje, Ontem, data extensa MAIÚSCULA ou Sem data. */
export function rotuloDiaLongo(chave, { hoje = '', ontem = '' } = {}) {
    if (typeof chave !== 'string' || chave === '') return 'Sem data';
    if (chave === hoje) return 'Hoje';
    if (chave === ontem) return 'Ontem';
    if (!DIA_RE.test(chave)) return 'Sem data';
    const [ano, mes, dia] = chave.split('-').map((n) => Number(n));
    try {
        return new Intl.DateTimeFormat('pt-BR', {
            timeZone: 'UTC',
            weekday: 'long',
            day: '2-digit',
            month: 'long',
            year: 'numeric',
        })
            .format(new Date(Date.UTC(ano, mes - 1, dia, 12)))
            .toUpperCase();
    } catch {
        return `${doisDigitos(dia)}/${doisDigitos(mes)}/${ano}`;
    }
}

/** Rótulo curto do grupo (<768 px): Hoje, Ontem, dd/mm ou Sem data. */
export function rotuloDiaCurto(chave, { hoje = '', ontem = '' } = {}) {
    if (typeof chave !== 'string' || chave === '') return 'Sem data';
    if (chave === hoje) return 'Hoje';
    if (chave === ontem) return 'Ontem';
    if (!DIA_RE.test(chave)) return 'Sem data';
    return `${chave.slice(8, 10)}/${chave.slice(5, 7)}`;
}

/**
 * Partição do dia por status, igual a `lib/pedidos/partir-do-dia.ts` do CRM:
 * vendas = todos menos `rascunho` e `cancelado`; orçamentos = `rascunho`;
 * cancelados = `cancelado`.
 */
export function partirDoDia(itens) {
    const lista = Array.isArray(itens) ? itens.filter((p) => p && typeof p === 'object') : [];
    const soma = (arr) =>
        arr.reduce((s, p) => {
            const n = Number(p?.total_cents ?? 0);
            return s + (Number.isFinite(n) ? n : 0);
        }, 0);
    const ehOrcamento = (p) => p.status === 'rascunho';
    const ehCancelado = (p) => p.status === 'cancelado';
    const vendas = lista.filter((p) => !ehOrcamento(p) && !ehCancelado(p));
    const orcamentos = lista.filter(ehOrcamento);
    const cancelados = lista.filter(ehCancelado);
    return {
        vendas: { n: vendas.length, total: soma(vendas) },
        orcamentos: { n: orcamentos.length, total: soma(orcamentos) },
        cancelados: { n: cancelados.length, total: soma(cancelados) },
        fecha: soma(lista),
    };
}

/**
 * Resumo do dia (`N pedidos · R$ X · N orçamentos · R$ Y · N cancelados · R$ Z`).
 * Com mais de uma moeda no grupo, só as contagens (valor não pode mentir).
 * O trecho de cancelados volta separado para o template pintar com --fb-critical.
 */
export function resumoDoDia(itens) {
    const partes = partirDoDia(itens);
    const lista = Array.isArray(itens) ? itens.filter((p) => p && typeof p === 'object') : [];
    const moedas = new Set(
        lista.map((p) => (typeof p.moeda === 'string' && /^[A-Za-z]{3}$/.test(p.moeda) ? p.moeda.toUpperCase() : 'BRL')),
    );
    const mista = moedas.size > 1;
    const moeda = [...moedas][0] || 'BRL';
    const plural = (n, singular, pluralForma) => `${n} ${n === 1 ? singular : pluralForma}`;
    const comValor = (texto, total) => (mista ? texto : `${texto} · ${formatarMoedaCents(total, moeda)}`);
    const principal = [comValor(plural(partes.vendas.n, 'pedido', 'pedidos'), partes.vendas.total)];
    if (partes.orcamentos.n > 0) {
        principal.push(comValor(plural(partes.orcamentos.n, 'orçamento', 'orçamentos'), partes.orcamentos.total));
    }
    let cancelados = '';
    if (partes.cancelados.n > 0) {
        cancelados = ` · ${comValor(plural(partes.cancelados.n, 'cancelado', 'cancelados'), partes.cancelados.total)}`;
    }
    return {
        principal: principal.join(' · '),
        cancelados,
        texto: `${principal.join(' · ')}${cancelados}`,
        moedaMista: mista,
    };
}

/**
 * Agrupa os pedidos recebidos (a página do servidor) por dia civil no fuso da
 * organização. Grupos em chave decrescente; "Sem data" sempre no fim. Dentro
 * do grupo a ordem do servidor é preservada. `resumir` só deve ser true quando
 * a página contém o conjunto filtrado inteiro (`pedidos.length === total`).
 */
export function agruparPedidosPorDia(pedidos, { fuso = FUSO_PADRAO, agora = new Date(), resumir = false } = {}) {
    const lista = Array.isArray(pedidos) ? pedidos.filter((p) => p && typeof p === 'object') : [];
    const emVigor = fusoOuPadrao(fuso);
    const instanteAgora = agora instanceof Date ? agora : new Date(agora ?? Date.now());
    const hoje = chaveDoDia(instanteAgora, emVigor);
    const ontem = chaveAnterior(hoje);
    const mapa = new Map();
    for (const pedido of lista) {
        const chave = chaveDoDia(pedido.created_at, emVigor);
        if (!mapa.has(chave)) mapa.set(chave, []);
        mapa.get(chave).push(pedido);
    }
    const chaves = [...mapa.keys()].sort((a, b) => {
        if (a === b) return 0;
        if (a === '') return 1;
        if (b === '') return -1;
        return a < b ? 1 : -1;
    });
    return chaves.map((chave) => {
        const itens = mapa.get(chave) || [];
        return {
            chave,
            chaveDado: chave === '' ? 'sem-data' : chave,
            semData: chave === '',
            rotuloLongo: rotuloDiaLongo(chave, { hoje, ontem }),
            rotuloCurto: rotuloDiaCurto(chave, { hoje, ontem }),
            resumo: resumir ? resumoDoDia(itens) : null,
            linhas: itens.map((p) => linhaDaLista(p, emVigor)),
        };
    });
}

export function normalizarLista(corpo) {
    const data = corpo && typeof corpo === 'object' && corpo.data && typeof corpo.data === 'object' ? corpo.data : {};
    const pedidos = Array.isArray(data.pedidos) ? data.pedidos.filter((p) => p && typeof p === 'object') : [];
    // O BFF pode mandar o vendedor como `{ id, nome }` ou `{ user_id, nome }`
    // (e futuramente `mercos: true` para emissores sem usuário do CRM).
    const vendedores = Array.isArray(data.vendedores)
        ? data.vendedores
              .filter((v) => v && typeof v === 'object')
              .map((v) => ({
                  user_id:
                      typeof v.user_id === 'string' && v.user_id !== ''
                          ? v.user_id
                          : typeof v.id === 'string'
                            ? v.id
                            : '',
                  nome: typeof v.nome === 'string' ? v.nome : '',
                  mercos: v.mercos === true,
              }))
              .filter((v) => v.user_id !== '')
        : [];
    const opcoesBruto = data.opcoes && typeof data.opcoes === 'object' ? data.opcoes : {};
    const statusOpcoes = Array.isArray(opcoesBruto.status)
        ? opcoesBruto.status.filter((s) => typeof s === 'string' && STATUS_PEDIDO.includes(s))
        : [];
    const origemOpcoes = Array.isArray(opcoesBruto.origens)
        ? opcoesBruto.origens.filter((s) => typeof s === 'string' && ORIGENS_PEDIDO.includes(s))
        : [];
    return {
        pedidos,
        total: Math.max(0, numeroSeguro(data.total)),
        pagina: Math.max(1, numeroSeguro(data.pagina, 1)),
        porPagina: Math.max(1, numeroSeguro(data.por_pagina, PEDIDOS_POR_PAGINA)),
        limite: Math.max(1, numeroSeguro(data.limite, PEDIDOS_LIMITE)),
        fusoHorario: fusoValido(data.fuso_horario) ? data.fuso_horario.trim() : FUSO_PADRAO,
        vendedores,
        opcoes: {
            status: statusOpcoes.length > 0 ? statusOpcoes : [...STATUS_PEDIDO],
            origens: origemOpcoes.length > 0 ? origemOpcoes : [...ORIGENS_PEDIDO],
        },
    };
}

export function normalizarDetalhe(corpo) {
    const data = corpo && typeof corpo === 'object' && corpo.data && typeof corpo.data === 'object' ? corpo.data : {};
    const pedido = data.pedido && typeof data.pedido === 'object' ? data.pedido : null;
    const itens = Array.isArray(data.itens) ? data.itens.filter((i) => i && typeof i === 'object') : [];
    const contato = data.contato && typeof data.contato === 'object' ? data.contato : null;
    const totaisBruto = data.totais && typeof data.totais === 'object' ? data.totais : {};
    const totais = {
        itens: Math.max(0, numeroSeguro(totaisBruto.itens, itens.length)),
        subtotal_cents: numeroSeguro(totaisBruto.subtotal_cents, numeroSeguro(pedido?.subtotal_cents)),
        desconto_cents: numeroSeguro(totaisBruto.desconto_cents, numeroSeguro(pedido?.desconto_cents)),
        frete_cents: numeroSeguro(totaisBruto.frete_cents, numeroSeguro(pedido?.frete_cents)),
        total_cents: numeroSeguro(totaisBruto.total_cents, numeroSeguro(pedido?.total_cents)),
    };
    return { pedido, itens, contato, totais };
}

export function rotuloStatus(status) {
    return ROTULOS_STATUS[status] ?? '—';
}

export function rotuloOrigem(origem) {
    const chave = typeof origem === 'string' ? origem.trim() : '';
    if (chave === '') return '—';
    return ROTULOS_ORIGEM[chave] ?? chave;
}

export function rotuloFormaPagamento(forma) {
    const chave = typeof forma === 'string' ? forma.trim() : '';
    if (chave === '') return '—';
    return Object.prototype.hasOwnProperty.call(ROTULOS_FORMA_PAGAMENTO, chave) ? ROTULOS_FORMA_PAGAMENTO[chave] : '—';
}

export function rotuloVendedor(pedido) {
    const nome = typeof pedido?.vendedor_nome === 'string' ? pedido.vendedor_nome.trim() : '';
    if (nome !== '') return nome;
    const id = typeof pedido?.vendedor_user_id === 'string' ? pedido.vendedor_user_id : '';
    return id !== '' ? id.slice(0, 8) : '—';
}

export function numeroDoPedido(pedido) {
    if (pedido?.numero !== null && pedido?.numero !== undefined && String(pedido.numero).trim() !== '') {
        return String(pedido.numero);
    }
    const mercos = pedido?.numero_mercos;
    if (mercos !== null && mercos !== undefined && String(mercos).trim() !== '') {
        return `Mercos ${mercos}`;
    }
    const id = typeof pedido?.id === 'string' ? pedido.id : '';
    return id !== '' ? id.slice(0, 8) : '—';
}

export function nomeDoCliente(pedido) {
    const nome = typeof pedido?.cliente_nome === 'string' ? pedido.cliente_nome.trim() : '';
    return nome !== '' ? nome : 'Sem nome';
}

export function formatarMoedaCents(cents, moeda = 'BRL') {
    if (cents === null || cents === undefined || (typeof cents === 'string' && cents.trim() === '')) return '—';
    const valor = Number(cents);
    if (!Number.isFinite(valor)) return '—';
    try {
        return new Intl.NumberFormat('pt-BR', {
            style: 'currency',
            currency: typeof moeda === 'string' && /^[A-Za-z]{3}$/.test(moeda) ? moeda.toUpperCase() : 'BRL',
        }).format(valor / 100);
    } catch {
        return `R$ ${(valor / 100).toFixed(2).replace('.', ',')}`;
    }
}

export function formatarDataHora(iso, fuso = FUSO_PADRAO) {
    if (typeof iso !== 'string' || iso.trim() === '') return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    try {
        return new Intl.DateTimeFormat('pt-BR', {
            timeZone: fusoOuPadrao(fuso),
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        }).format(d);
    } catch {
        return d.toISOString().slice(0, 16).replace('T', ' ');
    }
}

export function formatarData(iso, fuso = FUSO_PADRAO) {
    if (typeof iso !== 'string' || iso.trim() === '') return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    try {
        return new Intl.DateTimeFormat('pt-BR', {
            timeZone: fusoOuPadrao(fuso),
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
        }).format(d);
    } catch {
        return d.toISOString().slice(0, 10);
    }
}

export function enderecoDoContato(contato) {
    if (!contato || typeof contato !== 'object') return '';
    const partes = [];
    const rua = [contato.logradouro, contato.numero_end].filter((v) => typeof v === 'string' && v.trim() !== '').join(', ');
    if (rua !== '') partes.push(rua);
    if (typeof contato.complemento === 'string' && contato.complemento.trim() !== '') partes.push(contato.complemento.trim());
    if (typeof contato.bairro === 'string' && contato.bairro.trim() !== '') partes.push(contato.bairro.trim());
    const cidadeUf = [contato.cidade, contato.uf]
        .filter((v) => typeof v === 'string' && v.trim() !== '')
        .map((v) => v.trim())
        .join('/');
    if (cidadeUf !== '') partes.push(cidadeUf);
    if (typeof contato.cep === 'string' && contato.cep.trim() !== '') partes.push(`CEP ${contato.cep.trim()}`);
    return partes.join(' — ');
}

/** Linha da lista já formatada para o template (sem lógica no hbs). */
export function linhaDaLista(pedido, fuso = FUSO_PADRAO) {
    return {
        id: typeof pedido?.id === 'string' ? pedido.id : '',
        numero: numeroDoPedido(pedido),
        cliente: nomeDoCliente(pedido),
        statusRotulo: rotuloStatus(pedido?.status),
        origemRotulo: rotuloOrigem(pedido?.origem),
        vendedor: rotuloVendedor(pedido),
        totalFormatado: formatarMoedaCents(pedido?.total_cents, pedido?.moeda ?? 'BRL'),
        criadoEm: formatarDataHora(pedido?.created_at, fuso),
    };
}

export function itemDaLista(item) {
    const desconto = Number(item?.desconto_pct);
    const qtd = Number(item?.quantidade);
    return {
        id: typeof item?.id === 'string' ? item.id : '',
        produtoNome: typeof item?.produto_nome === 'string' && item.produto_nome.trim() !== '' ? item.produto_nome.trim() : 'Item',
        produtoCodigo: typeof item?.produto_codigo === 'string' ? item.produto_codigo.trim() : '',
        quantidade: Number.isFinite(qtd) ? qtd : 0,
        precoUnit: formatarMoedaCents(item?.preco_unit_cents),
        desconto: Number.isFinite(desconto) && desconto > 0 ? `${desconto}%` : '—',
        subtotal: formatarMoedaCents(item?.subtotal_cents),
    };
}

export function mensagemErroPedidos(status, code) {
    if (status === 401) return 'Sua sessão expirou. Entre novamente para continuar.';
    if (status === 403) return 'Você não tem permissão para ver os pedidos desta organização.';
    if (status === 404 || code === 'not_found') return 'Pedido não encontrado.';
    if (status === 422 || code === 'invalid_request') return 'Revise os filtros informados e tente novamente.';
    if (status === 429) return 'Muitas consultas. Aguarde um momento e tente novamente.';
    if (status >= 500 || status === 0) return 'Não foi possível falar com o servidor agora. Tente novamente em instantes.';
    return 'Não foi possível concluir a consulta.';
}

export function erroNormalizado(erro) {
    return {
        status: Number(erro?.status) || 0,
        code: erro?.code ?? 'erro',
        message: erro?.message ?? 'Não foi possível concluir a consulta.',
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
        (status === 401
            ? 'unauthenticated'
            : status === 403
              ? 'forbidden_role'
              : status === 404
                ? 'not_found'
                : status === 422
                  ? 'invalid_request'
                  : 'erro');
    return { code };
}

async function requisitarGet(caminho) {
    const url = caminhoSeguro(caminho);
    if (!url) throw new ErroPedidos(400, 'invalid_path', 'Caminho inválido.');
    let resposta;
    try {
        resposta = await fetch(url, {
            method: 'GET',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { Accept: 'application/json' },
        });
    } catch {
        throw new ErroPedidos(0, 'unavailable', mensagemErroPedidos(0, 'unavailable'));
    }
    let corpo = null;
    try {
        corpo = await resposta.json();
    } catch {
        corpo = null;
    }
    if (!resposta.ok) {
        const e = extrairErro(corpo, resposta.status);
        throw new ErroPedidos(resposta.status, e.code, mensagemErroPedidos(resposta.status, e.code));
    }
    return corpo && typeof corpo === 'object' ? corpo : { data: {} };
}

export async function carregarPedidos(filtros = {}) {
    const erro = validarFiltrosPedidos(filtros);
    if (erro) throw new ErroPedidos(422, 'invalid_request', erro);
    const caminho = `${PEDIDOS_BFF_BASE}${montarQueryPedidos(filtros)}`;
    const corpo = await requisitarGet(caminho);
    return normalizarLista(corpo);
}

export async function carregarPedido(id) {
    const bruto = typeof id === 'string' ? id.trim() : '';
    if (!uuidValido(bruto)) throw new ErroPedidos(404, 'not_found', mensagemErroPedidos(404, 'not_found'));
    const corpo = await requisitarGet(`${PEDIDOS_BFF_BASE}/${encodeURIComponent(bruto)}`);
    const detalhe = normalizarDetalhe(corpo);
    if (!detalhe.pedido) throw new ErroPedidos(404, 'not_found', mensagemErroPedidos(404, 'not_found'));
    return detalhe;
}
