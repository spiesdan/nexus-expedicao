/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (Cargas F1 leitura + mapa/rota no console). */
/**
 * Contrato de leitura das telas Cargas do console novo (`cargas-f1-v1`):
 *   GET /api/v1/expedicao-bff/cargas                → lista paginada/filtros
 *   GET /api/v1/expedicao-bff/cargas/{id}           → detalhe (cabeçalho/itens/resumos)
 *   GET /api/v1/expedicao-bff/cargas/{id}/rota      → geometria salva e paradas
 *   GET /api/v1/expedicao-bff/cargas/{id}/enderecos → paradas numeradas + metadado do mapa
 *   GET /api/v1/expedicao-bff/cargas/{id}/mapa      → imagem same-origin (usada direto no <img>)
 *
 * Toda regra (tenant, filtros, período, teto 200, total exato, ordenação,
 * coordenadas, numeração pino↔parada e metadado do mapa) vem do servidor.
 * Aqui só validamos forma, montamos a query em allowlist e formatamos para
 * leitura — sem regra de negócio, sem chave/segredo no bundle.
 */

export const CARGAS_BFF_BASE = '/api/v1/expedicao-bff/cargas';
export const CARGAS_LIMITE = 200;
export const CARGAS_POR_PAGINA = 50;
export const CARGAS_POR_PAGINA_MAX = 100;
export const CONTRATO_CARGAS = 'cargas-f1-v1';
export const TITULO_TELA = 'Cargas';
export const SUBTITULO_TELA = 'Cargas da organização (somente leitura).';
export const AVISO_RECORTE_CARGAS = 'O limite por consulta é de 200 cargas. Refine os filtros para ver as demais.';
export const FUSO_CARGAS = 'America/Sao_Paulo';

export const STATUS_DA_CARGA = ['montando', 'em_rota', 'concluida', 'cancelada'];

export const ROTULOS_STATUS_CARGA = {
    montando: 'Montando',
    em_rota: 'Em rota',
    concluida: 'Concluída',
    cancelada: 'Cancelada',
};

export const TONS_STATUS_CARGA = {
    montando: 'is-warn',
    em_rota: 'is-info',
    concluida: 'is-ok',
    cancelada: 'is-critical',
};

export const ROTULO_STATUS_DESCONHECIDO = 'Situação não informada';

export const ROTULOS_NA_CARGA = {
    na_carga: 'Na carga',
    em_rota: 'Em rota',
    em_atendimento: 'Em atendimento',
    entregue: 'Entregue',
    devolvido: 'Devolvido',
};

export const ROTULOS_PRECISAO = {
    porta: 'Porta',
    pino_rua: 'Pino de rua',
    pino_bairro: 'Pino de bairro',
    pino_cidade: 'Pino de cidade',
    pino_aproximado: 'Pino aproximado',
    pino_confirmado: 'Pino confirmado',
};

export const ROTULOS_FONTE = {
    google_maps: 'Google Maps',
    cnefe: 'CNEFE',
    receita: 'Receita',
    openstreetmap: 'OpenStreetMap',
    openfreemap: 'OpenFreeMap',
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIA_RE = /^\d{4}-\d{2}-\d{2}$/;
const BUSCA_NUMERO_RE = /^(?:carga\s*)?#?(\d{1,9})$/i;
const ID_CARGA_PERMITIDO_RE = /^[A-Za-z0-9_-]{1,200}$/;

export class ErroCargas extends Error {
    constructor(status, code, message) {
        super(message);
        this.name = 'ErroCargas';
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

export function quebraGlosa(...partes) {
    return partes.filter((p) => typeof p === 'string' && p.trim() !== '').join(' · ');
}

export function dataValidaDia(valor) {
    const bruto = textoDeFiltro(valor, 10);
    if (bruto === '') return true;
    if (!DIA_RE.test(bruto)) return false;
    const [ano, mes, dia] = bruto.split('-').map((n) => Number(n));
    const d = new Date(Date.UTC(ano, mes - 1, dia));
    return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

export function buscaNumeroValida(valor) {
    const bruto = textoDeFiltro(valor, 30);
    if (bruto === '') return true;
    const m = BUSCA_NUMERO_RE.exec(bruto);
    if (!m) return false;
    const n = Number(m[1]);
    return Number.isSafeInteger(n) && n >= 1;
}

/** Validação local de forma (o servidor continua sendo a autoridade). */
export function validarFiltrosCargas(filtros = {}) {
    const status = textoDeFiltro(filtros?.status, 30);
    if (status !== '' && !STATUS_DA_CARGA.includes(status)) return 'Status inválido.';
    const de = textoDeFiltro(filtros?.de, 10);
    const ate = textoDeFiltro(filtros?.ate, 10);
    if (!dataValidaDia(de)) return 'Data inicial inválida. Use o formato AAAA-MM-DD.';
    if (!dataValidaDia(ate)) return 'Data final inválida. Use o formato AAAA-MM-DD.';
    if (de !== '' && ate !== '' && de > ate) return 'A data inicial não pode ser depois da data final.';
    if (!buscaNumeroValida(filtros?.busca)) return 'Informe o número da carga (1 a 9 dígitos).';
    return null;
}

/** Query string só com as chaves da allowlist do contrato `cargas-f1-v1`. */
export function montarQueryCargas(filtros = {}) {
    const params = new URLSearchParams();
    const status = textoDeFiltro(filtros?.status, 30);
    if (status !== '' && STATUS_DA_CARGA.includes(status)) params.set('status', status);
    const de = textoDeFiltro(filtros?.de, 10);
    if (DIA_RE.test(de)) params.set('de', de);
    const ate = textoDeFiltro(filtros?.ate, 10);
    if (DIA_RE.test(ate)) params.set('ate', ate);
    const busca = textoDeFiltro(filtros?.busca, 30);
    if (busca !== '' && buscaNumeroValida(busca)) params.set('busca', busca);
    const pagina = Number(filtros?.pagina);
    if (Number.isInteger(pagina) && pagina >= 1) params.set('pagina', String(pagina));
    const porPagina = Number(filtros?.porPagina);
    if (Number.isInteger(porPagina) && porPagina >= 1 && porPagina <= CARGAS_POR_PAGINA_MAX) {
        params.set('por_pagina', String(porPagina));
    }
    const qs = params.toString();
    return qs === '' ? '' : `?${qs}`;
}

function numeroSeguro(valor, padrao = 0) {
    const n = Number(valor);
    return Number.isFinite(n) ? n : padrao;
}

function objeto(valor) {
    return valor && typeof valor === 'object' ? valor : {};
}

function listaDeObjetos(valor) {
    return Array.isArray(valor) ? valor.filter((item) => item && typeof item === 'object') : [];
}

function textoOuVazio(valor) {
    return typeof valor === 'string' ? valor.trim() : '';
}

function numeroOuNulo(valor) {
    if (typeof valor === 'number' && Number.isFinite(valor)) return valor;
    if (typeof valor === 'string' && valor.trim() !== '') {
        const n = Number(valor);
        if (Number.isFinite(n)) return n;
    }
    return null;
}

export function normalizarListaCargas(corpo) {
    const data = objeto(objeto(corpo).data);
    const cargas = listaDeObjetos(data.cargas);
    const opcoesBruto = objeto(data.opcoes);
    const statusOpcoes = Array.isArray(opcoesBruto.status) ? opcoesBruto.status.filter((s) => typeof s === 'string' && STATUS_DA_CARGA.includes(s)) : [];
    return {
        cargas,
        total: Math.max(0, numeroSeguro(data.total)),
        pagina: Math.max(1, numeroSeguro(data.pagina, 1)),
        porPagina: Math.max(1, numeroSeguro(data.por_pagina, CARGAS_POR_PAGINA)),
        limite: Math.max(1, numeroSeguro(data.limite, CARGAS_LIMITE)),
        opcoes: {
            status: statusOpcoes.length > 0 ? statusOpcoes : [...STATUS_DA_CARGA],
        },
    };
}

export function normalizarDetalheCarga(corpo) {
    const data = objeto(objeto(corpo).data);
    const carga = objeto(data.carga);
    const resumoBruto = objeto(data.resumo);
    const rotaBruta = objeto(data.rota);
    const publicacaoBruta = objeto(data.publicacao);
    return {
        carga,
        itens: listaDeObjetos(data.itens),
        resumo: {
            total_pedidos: Math.max(0, numeroSeguro(resumoBruto.total_pedidos)),
            na_carga: Math.max(0, numeroSeguro(resumoBruto.na_carga)),
            em_rota: Math.max(0, numeroSeguro(resumoBruto.em_rota)),
            em_atendimento: Math.max(0, numeroSeguro(resumoBruto.em_atendimento)),
            entregues: Math.max(0, numeroSeguro(resumoBruto.entregues)),
            devolvidos: Math.max(0, numeroSeguro(resumoBruto.devolvidos)),
        },
        rota: {
            versao: Math.max(0, numeroSeguro(rotaBruta.versao)),
            em: typeof rotaBruta.em === 'string' ? rotaBruta.em : null,
            versao_confirmada: numeroOuNulo(rotaBruta.versao_confirmada),
            confirmada_em: typeof rotaBruta.confirmada_em === 'string' ? rotaBruta.confirmada_em : null,
            tem_geometria: Boolean(rotaBruta.tem_geometria),
            distancia_m: numeroOuNulo(rotaBruta.distancia_m),
            duracao_s: numeroOuNulo(rotaBruta.duracao_s),
        },
        publicacao: {
            status: typeof publicacaoBruta.status === 'string' ? publicacaoBruta.status : '',
            primeira_publicacao: Boolean(publicacaoBruta.primeira_publicacao),
            iniciada_em: typeof publicacaoBruta.iniciada_em === 'string' ? publicacaoBruta.iniciada_em : null,
            finalizada_em: typeof publicacaoBruta.finalizada_em === 'string' ? publicacaoBruta.finalizada_em : null,
        },
    };
}

export function normalizarRotaCarga(corpo) {
    const data = objeto(objeto(corpo).data);
    return {
        carga: objeto(data.carga),
        itens: listaDeObjetos(data.itens),
        paradas: listaDeObjetos(data.paradas),
        ultimaPosicao: data.ultima_posicao && typeof data.ultima_posicao === 'object' ? data.ultima_posicao : null,
        gpsSemSinalMinutos: numeroOuNulo(data.gps_sem_sinal_minutos),
        rotaVersao: numeroSeguro(data.rota_versao, 0),
        distribuicao: data.distribuicao && typeof data.distribuicao === 'object' ? data.distribuicao : null,
        historicoRotas: listaDeObjetos(data.historico_rotas),
    };
}

export function normalizarEnderecoCarga(bruto) {
    const d = objeto(bruto);
    if (!bruto || typeof bruto !== 'object') return null;
    const mapa = objeto(d.mapa);
    return {
        endereco: textoOuVazio(d.endereco),
        latitude: numeroOuNulo(d.latitude),
        longitude: numeroOuNulo(d.longitude),
        fonte: typeof d.fonte === 'string' ? d.fonte : 'openstreetmap',
        precisao: typeof d.precisao === 'string' ? d.precisao : 'pino_aproximado',
        mapa: {
            provedor: typeof mapa.provedor === 'string' ? mapa.provedor : 'osm',
            degradado: Boolean(mapa.degradado),
            motivo_degradacao: typeof mapa.motivo_degradacao === 'string' ? mapa.motivo_degradacao : null,
            atribuicao: typeof mapa.atribuicao === 'string' && mapa.atribuicao.trim() !== '' ? mapa.atribuicao.trim() : '© OpenStreetMap contributors',
            mapa_url: typeof mapa.mapa_url === 'string' ? mapa.mapa_url : null,
        },
        entrada_confirmada_em: typeof d.entrada_confirmada_em === 'string' ? d.entrada_confirmada_em : null,
        entrada_confirmada_por: typeof d.entrada_confirmada_por === 'string' ? d.entrada_confirmada_por : null,
        recuperacao: d.recuperacao && typeof d.recuperacao === 'object' ? d.recuperacao : null,
    };
}

export function normalizarEnderecosCarga(corpo) {
    const data = objeto(objeto(corpo).data);
    const itens = listaDeObjetos(data.itens);
    const normalizados = [];
    for (const item of itens) {
        const endereco = normalizarEnderecoCarga(item.endereco);
        if (!endereco) continue;
        normalizados.push({
            destination_id: textoOuVazio(item.destination_id),
            order_ids: Array.isArray(item.order_ids) ? item.order_ids.filter((id) => typeof id === 'string') : [],
            endereco,
        });
    }
    return {
        total: Number.isFinite(Number(data.total)) ? Math.max(0, Number(data.total)) : normalizados.length,
        itens: normalizados.map((item, indice) => ({ ...item, numero: indice + 1 })),
    };
}

export function pontoDeGeometriaValido(ponto) {
    if (Array.isArray(ponto)) {
        if (ponto.length < 2) return false;
        const lng = Number(ponto[0]);
        const lat = Number(ponto[1]);
        return Number.isFinite(lng) && Number.isFinite(lat);
    }
    if (ponto && typeof ponto === 'object') {
        const lng = Number(ponto.lng ?? ponto.longitude);
        const lat = Number(ponto.lat ?? ponto.latitude);
        return Number.isFinite(lng) && Number.isFinite(lat);
    }
    return false;
}

/**
 * A rota salva só conta como desenhável com ≥2 pontos válidos em
 * `carga.rota_geojson.geometria` (não basta `resumo.rota.tem_geometria`).
 */
export function geometriaDaRota(rotaNormalizada) {
    const carga = objeto(objeto(rotaNormalizada).carga);
    const geojson = objeto(carga.rota_geojson);
    const geometria = Array.isArray(geojson.geometria) ? geojson.geometria : [];
    return geometria.filter(pontoDeGeometriaValido).length >= 2;
}

export function rotuloStatusCarga(status) {
    const chave = typeof status === 'string' ? status.trim() : '';
    return Object.prototype.hasOwnProperty.call(ROTULOS_STATUS_CARGA, chave) ? ROTULOS_STATUS_CARGA[chave] : ROTULO_STATUS_DESCONHECIDO;
}

export function tomStatusCarga(status) {
    const chave = typeof status === 'string' ? status.trim() : '';
    return TONS_STATUS_CARGA[chave] ?? 'is-neutral';
}

export function rotuloNaCarga(status) {
    const chave = typeof status === 'string' ? status.trim() : '';
    return Object.prototype.hasOwnProperty.call(ROTULOS_NA_CARGA, chave) ? ROTULOS_NA_CARGA[chave] : ROTULO_STATUS_DESCONHECIDO;
}

export function rotuloPrecisao(valor) {
    const chave = typeof valor === 'string' ? valor.trim() : '';
    return ROTULOS_PRECISAO[chave] ?? 'Pino aproximado';
}

export function rotuloFonte(valor) {
    const chave = typeof valor === 'string' ? valor.trim() : '';
    return ROTULOS_FONTE[chave] ?? 'OpenStreetMap';
}

/** Número canônico da carga (`Carga 003`), igual a `numeroDaCarga` do Nexus. */
export function numeroDaCarga(numero) {
    const n = Number(numero);
    if (!Number.isFinite(n) || n <= 0) return 'Carga';
    return `Carga ${String(Math.trunc(n)).padStart(3, '0')}`;
}

export function formatarDataHora(iso, fuso = FUSO_CARGAS) {
    if (typeof iso !== 'string' || iso.trim() === '') return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    try {
        return new Intl.DateTimeFormat('pt-BR', {
            timeZone: fuso,
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        }).format(d);
    } catch {
        return '—';
    }
}

export function formatarCentavos(cents, moeda = 'BRL') {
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

export function formatarDistancia(metros) {
    const n = numeroOuNulo(metros);
    if (n === null || n < 0) return '—';
    if (n < 1000) return `${Math.round(n)} m`;
    return `${(n / 1000).toFixed(1).replace('.', ',')} km`;
}

export function formatarDuracao(segundos) {
    const n = numeroOuNulo(segundos);
    if (n === null || n < 0) return '—';
    if (n < 60) return `${Math.round(n)} s`;
    if (n < 3600) return `${Math.trunc(n / 60)} min`;
    const horas = Math.trunc(n / 3600);
    const minutos = Math.trunc((n % 3600) / 60);
    return `${horas} h ${minutos} min`;
}

export function linhaDaListaCarga(carga) {
    const c = objeto(carga);
    const placa = textoOuVazio(c.placa);
    const tipo = textoOuVazio(c.veiculo_tipo);
    return {
        id: textoOuVazio(c.id),
        numero: numeroDaCarga(c.numero),
        statusRotulo: rotuloStatusCarga(c.status),
        statusTom: tomStatusCarga(c.status),
        placa: placa || '—',
        veiculoTipo: tipo,
        motorista: textoOuVazio(c.motorista_nome) || '—',
        criadaEm: formatarDataHora(c.created_at),
    };
}

export function mensagemErroCargas(status, code) {
    if (status === 401) return 'Sua sessão expirou. Entre novamente para continuar.';
    if (status === 403) return 'Você não tem permissão para ver as cargas desta organização.';
    if (status === 404 || code === 'not_found') return 'Carga não encontrada.';
    if (status === 422 || code === 'invalid_request' || code === 'validacao') return 'Revise os filtros informados e tente novamente.';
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
    const fonte = objeto(corpo);
    const erro = fonte.error;
    const objetoErro = erro && typeof erro === 'object' ? erro : null;
    const code =
        objetoErro?.codigo ??
        objetoErro?.code ??
        fonte.codigo ??
        fonte.code ??
        (status === 401 ? 'unauthenticated' : status === 403 ? 'forbidden_role' : status === 404 ? 'not_found' : status === 422 ? 'invalid_request' : 'erro');
    return { code };
}

async function requisitarGet(caminho) {
    const url = caminhoSeguro(caminho);
    if (!url) throw new ErroCargas(400, 'invalid_path', 'Caminho inválido.');
    let resposta;
    try {
        resposta = await fetch(url, {
            method: 'GET',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { Accept: 'application/json' },
        });
    } catch {
        throw new ErroCargas(0, 'unavailable', mensagemErroCargas(0, 'unavailable'));
    }
    let corpo = null;
    try {
        corpo = await resposta.json();
    } catch {
        corpo = null;
    }
    if (!resposta.ok) {
        const e = extrairErro(corpo, resposta.status);
        const message = typeof corpo?.error?.message === 'string' && corpo.error.message.trim() !== '' ? corpo.error.message.trim() : mensagemErroCargas(resposta.status, e.code);
        throw new ErroCargas(resposta.status, e.code, message);
    }
    return corpo && typeof corpo === 'object' ? corpo : { data: {} };
}

export function idCargaValido(id) {
    const bruto = typeof id === 'string' ? id.trim() : '';
    return bruto.length > 0 && bruto.length <= 200 && ID_CARGA_PERMITIDO_RE.test(bruto);
}

export async function carregarCargas(filtros = {}) {
    const erro = validarFiltrosCargas(filtros);
    if (erro) throw new ErroCargas(422, 'invalid_request', erro);
    const caminho = `${CARGAS_BFF_BASE}${montarQueryCargas(filtros)}`;
    const corpo = await requisitarGet(caminho);
    return normalizarListaCargas(corpo);
}

export async function carregarCarga(id) {
    if (!idCargaValido(id)) throw new ErroCargas(404, 'not_found', 'Carga não encontrada.');
    const corpo = await requisitarGet(`${CARGAS_BFF_BASE}/${encodeURIComponent(id.trim())}`);
    const detalhe = normalizarDetalheCarga(corpo);
    if (!detalhe.carga || Object.keys(detalhe.carga).length === 0) {
        throw new ErroCargas(404, 'not_found', 'Carga não encontrada.');
    }
    return detalhe;
}

export async function carregarRotaCarga(id) {
    if (!idCargaValido(id)) throw new ErroCargas(404, 'not_found', 'Carga não encontrada.');
    const corpo = await requisitarGet(`${CARGAS_BFF_BASE}/${encodeURIComponent(id.trim())}/rota`);
    return normalizarRotaCarga(corpo);
}

export async function carregarEnderecosCarga(id) {
    if (!idCargaValido(id)) throw new ErroCargas(404, 'not_found', 'Carga não encontrada.');
    const corpo = await requisitarGet(`${CARGAS_BFF_BASE}/${encodeURIComponent(id.trim())}/enderecos`);
    return normalizarEnderecosCarga(corpo);
}

const BLOCO_ROTA_INICIAL = Object.freeze({ estado: 'carregando', dado: null, erro: null });
const BLOCO_ENDERECOS_INICIAL = Object.freeze({ estado: 'carregando', dado: null, erro: null });

/** Estado inicial dos blocos independentes do detalhe (rota e endereços/mapa). */
export function estadoInicialBlocosCarga() {
    return {
        rota: { ...BLOCO_ROTA_INICIAL },
        enderecos: { ...BLOCO_ENDERECOS_INICIAL },
    };
}

async function carregarBloco(carregar, normalizarErro) {
    try {
        const dado = await carregar();
        return { estado: 'ok', dado, erro: null };
    } catch (erro) {
        return { estado: 'erro', dado: null, erro: normalizarErro(erro) };
    }
}

/**
 * Carrega `/rota` e `/enderecos` de forma independente (C-05): falha de `/rota`
 * nunca descarta `/enderecos` (mapa + paradas continuam) e falha de `/enderecos`
 * nunca apaga a rota. Nunca rejeita; devolve cada bloco com estado próprio.
 */
export async function carregarBlocosDoDetalhe(id, opcoes = {}) {
    const carregarRota = typeof opcoes.carregarRota === 'function' ? opcoes.carregarRota : carregarRotaCarga;
    const carregarEnderecos = typeof opcoes.carregarEnderecos === 'function' ? opcoes.carregarEnderecos : carregarEnderecosCarga;
    const normalizar = typeof opcoes.normalizarErro === 'function' ? opcoes.normalizarErro : erroNormalizado;
    const [rota, enderecos] = await Promise.all([carregarBloco(() => carregarRota(id), normalizar), carregarBloco(() => carregarEnderecos(id), normalizar)]);
    return { rota, enderecos };
}

/** Recarrega só `/rota` (retry do bloco de rota), sem tocar em `/enderecos`. */
export async function carregarBlocoRotaCarga(id, opcoes = {}) {
    const carregarRota = typeof opcoes.carregarRota === 'function' ? opcoes.carregarRota : carregarRotaCarga;
    const normalizar = typeof opcoes.normalizarErro === 'function' ? opcoes.normalizarErro : erroNormalizado;
    return carregarBloco(() => carregarRota(id), normalizar);
}

/** Recarrega só `/enderecos` (retry do mapa/paradas), sem tocar em `/rota`. */
export async function carregarBlocoEnderecosCarga(id, opcoes = {}) {
    const carregarEnderecos = typeof opcoes.carregarEnderecos === 'function' ? opcoes.carregarEnderecos : carregarEnderecosCarga;
    const normalizar = typeof opcoes.normalizarErro === 'function' ? opcoes.normalizarErro : erroNormalizado;
    return carregarBloco(() => carregarEnderecos(id), normalizar);
}

/**
 * Visão derivada dos blocos do detalhe: o mapa e as paradas dependem só de
 * `/enderecos` (+ erro da `<img>`); legenda/sem rota/indisponível dependem só
 * de `/rota`. A falha de um bloco nunca derruba o outro.
 */
export function avaliarBlocosCarga(blocoRota, blocoEnderecos, mapaImgFalhou = false) {
    const rotaEstado = blocoRota?.estado ?? 'carregando';
    const enderecosEstado = blocoEnderecos?.estado ?? 'carregando';
    const rota = blocoRota?.dado ?? null;
    const enderecos = blocoEnderecos?.dado && typeof blocoEnderecos.dado === 'object' ? blocoEnderecos.dado : { total: 0, itens: [] };
    const itens = Array.isArray(enderecos.itens) ? enderecos.itens : [];
    const temGeometria = Boolean(rota) && geometriaDaRota(rota);
    const temAlgumaCoordenada = itens.some((item) => {
        const e = item?.endereco;
        return e && typeof e.latitude === 'number' && Number.isFinite(e.latitude) && typeof e.longitude === 'number' && Number.isFinite(e.longitude);
    });
    const enderecosOk = enderecosEstado === 'ok';
    const semCoordenadas = enderecosOk && !temAlgumaCoordenada && !temGeometria;
    return {
        rotaEstado,
        enderecosEstado,
        rota,
        enderecos,
        enderecosCarregando: enderecosEstado === 'carregando',
        enderecosIndisponiveis: enderecosEstado === 'erro',
        rotaCarregando: rotaEstado === 'carregando',
        rotaOk: rotaEstado === 'ok',
        rotaIndisponivel: rotaEstado === 'erro',
        rotaErroMensagem: typeof blocoRota?.erro?.message === 'string' ? blocoRota.erro.message : '',
        enderecosErroMensagem: typeof blocoEnderecos?.erro?.message === 'string' ? blocoEnderecos.erro.message : '',
        temGeometria,
        semCoordenadas,
        mostrarFallbackMapa: enderecosEstado === 'erro' || (enderecosOk && Boolean(mapaImgFalhou)),
        mostrarImagemMapa: enderecosOk && !mapaImgFalhou && !semCoordenadas,
        mostrarLegendaRota: rotaEstado === 'ok' && temGeometria,
        mostrarSemRota: rotaEstado === 'ok' && !temGeometria,
        mostrarListaParadas: enderecosOk && itens.length > 0,
        totalParadas: enderecosOk ? (enderecos.total ?? 0) : null,
    };
}

/** URL same-origin da imagem do mapa da carga (nunca chave/URL externa no browser). */
export function urlDoMapaCarga(id) {
    if (!idCargaValido(id)) return null;
    return `${CARGAS_BFF_BASE}/${encodeURIComponent(id.trim())}/mapa`;
}

export function mapaDaCarga(enderecos) {
    const itens = Array.isArray(enderecos?.itens) ? enderecos.itens : [];
    for (const item of itens) {
        const mapa = item?.endereco?.mapa;
        if (mapa && typeof mapa === 'object') {
            return {
                degradado: Boolean(mapa.degradado),
                motivo_degradacao: typeof mapa.motivo_degradacao === 'string' ? mapa.motivo_degradacao : null,
                atribuicao: typeof mapa.atribuicao === 'string' ? mapa.atribuicao : '',
            };
        }
    }
    return { degradado: false, motivo_degradacao: null, atribuicao: '' };
}
