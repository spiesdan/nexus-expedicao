/* Modificado/adicionado pela Expedição Nexus em 2027-01-01 (P4.2-04 UI — Turnos e horas). */
/**
 * Dicionário PT-BR, formatadores e literais de estado da P4.2-04 (console
 * "Turnos e horas"). Fonte única dos textos visíveis: adendo Design/UX P4.2-04
 * (`gates/p4-2-04-adendo-design-ux-turnos-horas-20270101.md`, sha256
 * 9ec27ff2…). Nenhum rótulo é inventado aqui; chave desconhecida cai em
 * "Outro"/omissão, nunca no slug/código cru (DD-06).
 *
 * O contrato `p4204-v1` ainda não foi publicado: este módulo NÃO define rotas,
 * payloads nem regras de negócio. Limites, saldos, `state`, `situacao`,
 * durações e status vêm do servidor (DD-03); o cliente só formata.
 */

export const FLAG_TURNOS = 'p4_2_04_turnos';
// Contrato p4204-v1 (§5.1): BFF same-origin, allowlist fechada de 24 operações.
export const P4204_BFF_BASE = '/api/v1/expedicao/turnos';
export const CONTRATO_P4204 = 'p4204-v1';
export const LIMITE_AUDITORIA_MIN = 1;
export const LIMITE_AUDITORIA_MAX = 200;
export const LIMITE_AUDITORIA_PADRAO = 50;

export const TITULO_TELA = 'Turnos e horas';
export const SUBTITULO_TELA = 'Escalas, turnos, intervalos e horas trabalhadas da equipe.';
export const TITULO_SECAO_TURNOS = 'Turnos';
export const TITULO_SECAO_HORAS = 'Horas de serviço';
export const SUBTITULO_SECAO_HORAS = 'Jornada do motorista contra a regra adotada pela organização.';
export const TITULO_SECAO_INTERVALOS = 'Intervalos';
export const SUBTITULO_SECAO_INTERVALOS = 'Intervalos do motorista e histórico recente.';
export const TITULO_SECAO_ESCALA = 'Escala';
export const SUBTITULO_SECAO_ESCALA = 'Horários em que o motorista pode trabalhar e afastamentos.';
export const TITULO_SECAO_ALTERACOES = 'Alterações recentes';
export const TEXTO_AUDITORIA_SOMENTE_LEITURA =
    'Registro somente leitura: as alterações são registradas em sequência e não podem ser editadas nem excluídas. Mostra apenas alterações desta organização.';

export const AVISO_SOMENTE_LEITURA = 'Você tem acesso de leitura. Só um gestor pode alterar turnos, intervalos e escala.';
export const NOTA_TACOGRAFO = 'A direção é estimada a partir das posições informadas pelo aplicativo do motorista; não é um tacógrafo.';
export const AJUDA_INICIAR_INTERVALO =
    'O motorista continua online e compartilhando a localização, mas não recebe novos pedidos enquanto o intervalo estiver aberto.';
export const AJUDA_ENCERRAR_INTERVALO = 'O motorista volta a ficar disponível para novos pedidos.';
export const TEXTO_PEDIDO_HORARIOS =
    'O motorista pediu estes horários pelo aplicativo do motorista. Aprove para que passem a ser os horários planejados, ou recuse para manter os horários atuais.';
export const TEXTO_PEDIDO_RECUSADO = 'Você recusou os horários que o motorista pediu por último.';

// S-12 — módulo desligado (rota direta; sem dado/exemplo/filtro/CTA).
export const S12_TITULO = 'Este recurso não está ativado para esta organização';
export const S12_DESCRICAO = 'Fale com o administrador da sua organização para ativar este recurso.';

// §1.1 — status do turno (estado exibido = `state` do servidor; aliases v3/Fleet-Ops).
const STATUS_TURNO = {
    agendado: 'Agendado',
    upcoming: 'Agendado',
    scheduled: 'Agendado',
    em_andamento: 'Em andamento',
    on_shift: 'Em andamento',
    in_progress: 'Em andamento',
    concluido: 'Concluído',
    done: 'Concluído',
    completed: 'Concluído',
    cancelado: 'Cancelado',
    cancelled: 'Cancelado',
    canceled: 'Cancelado',
};
export function rotuloStatusTurno(valor) {
    return textoConhecido(STATUS_TURNO, valor);
}

// §1.2 — intervalo (OnBreak).
const STATUS_INTERVALO = { aberto: 'Em andamento', encerrado: 'Encerrado' };
const ORIGEM_INTERVALO = { app: 'Aplicativo do motorista', console: 'Console' };
export function rotuloStatusIntervalo(valor) {
    return textoConhecido(STATUS_INTERVALO, valor);
}
export function rotuloOrigemIntervalo(valor) {
    return textoConhecido(ORIGEM_INTERVALO, valor);
}

// §1.3 — horas / jornada.
export const REGRAS_JORNADA = {
    eu: 'União Europeia (CE 561/2006)',
    us_fmcsa: 'Estados Unidos (FMCSA)',
};
export const SEM_REGRA_JORNADA = 'Nenhuma regra de jornada configurada para esta organização.';
export function rotuloRegraJornada(regra) {
    if (regra === null || regra === undefined || regra === '') return SEM_REGRA_JORNADA;
    return textoConhecido(REGRAS_JORNADA, regra);
}

const SITUACAO_JORNADA = {
    em_dia: 'Em dia',
    proximo_limite: 'Próximo do limite',
    limite_atingido: 'Limite atingido',
    sem_regra: 'Sem regra configurada',
};
export function rotuloSituacaoJornada(valor) {
    return textoConhecido(SITUACAO_JORNADA, valor);
}

// blocos de escolta de horas (títulos literais do adendo §1.3)
export const BLOCOS_HORAS = {
    break: 'Direção desde o último intervalo',
    day: 'Direção hoje',
    duty: 'Jornada em andamento',
    week_driving: 'Direção na semana',
    week_duty_8_days: 'Trabalho em 8 dias',
    fortnight: 'Direção na quinzena',
    last_rest: 'Último descanso',
    situacao: 'Situação da jornada',
    timeline: 'Linha do tempo da jornada',
};
export const SEGMENTO_JORNADA = { driving: 'Direção', work: 'Trabalho', break: 'Intervalo' };
export function rotuloSegmentoJornada(valor) {
    return textoConhecido(SEGMENTO_JORNADA, valor);
}

// §1.4 — escala, disponibilidade e afastamentos.
export const DIAS_SEMANA_LONGO = [
    'Segunda-feira',
    'Terça-feira',
    'Quarta-feira',
    'Quinta-feira',
    'Sexta-feira',
    'Sábado',
    'Domingo',
];
export const DIAS_SEMANA_CURTO = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
export const DIA_SEM_DEFINICAO = '—';
export const ROTULO_LEITOR_SEM_HORARIO = 'Sem horário definido';
export const DIA_FOLGA = 'Folga';

const STATUS_PEDIDO = {
    pendente: 'Pendente',
    aprovado: 'Aprovado',
    recusado: 'Recusado',
    cancelado: 'Cancelado',
};
export function rotuloStatusPedido(valor) {
    return textoConhecido(STATUS_PEDIDO, valor);
}

const RECORRENCIA = { diaria: 'Diária', semanal: 'Semanal', mensal: 'Mensal' };
export function rotuloRecorrencia(valor) {
    return textoConhecido(RECORRENCIA, valor);
}

const STATUS_ESCALA = { rascunho: 'Rascunho', ativa: 'Ativa', arquivada: 'Arquivada' };
export function rotuloStatusEscala(valor) {
    return textoConhecido(STATUS_ESCALA, valor);
}

// §1.6 — auditoria / eventos.
const ACOES_AUDITORIA = {
    'turno.criado': 'Turno criado',
    'turno.atualizado': 'Turno atualizado',
    'turno.cancelado': 'Turno cancelado',
    'turno.excluido': 'Turno excluído',
    'intervalo.iniciado': 'Intervalo iniciado',
    'intervalo.encerrado': 'Intervalo encerrado',
    'escala.recorrente_criada': 'Escala recorrente criada',
    'escala.horarios_aprovados': 'Horários aprovados',
    'escala.horarios_recusados': 'Horários recusados',
    'escala.afastamento_solicitado': 'Afastamento solicitado',
    'escala.afastamento_aprovado': 'Afastamento aprovado',
    'escala.afastamento_recusado': 'Afastamento recusado',
    'escala.afastamento_cancelado': 'Afastamento cancelado',
};
export function rotuloAcaoAuditoria(acao) {
    return textoConhecido(ACOES_AUDITORIA, acao);
}

const ATORES_AUDITORIA = {
    usuario: 'Usuário',
    api_key: 'Chave de API da organização',
    motorista: 'Aplicativo do motorista',
    app: 'Aplicativo do motorista',
    sistema: 'Sistema',
};
export function rotuloAtorAuditoria(ator) {
    return textoConhecido(ATORES_AUDITORIA, ator);
}

const TIPOS_EVENTO_PUSH = {
    'driver.shift_changed': 'Turno alterado',
    'driver.shift_alert': 'Alerta de jornada',
    shift_starting: 'Turno começando',
};
const DETALHES_ALERTA = {
    break_due: 'Intervalo próximo do limite',
    limit_reached: 'Limite atingido',
};
const DETALHE_LIMITE = { break: 'Intervalo', day: 'Direção do dia', duty: 'Jornada' };
export function rotuloEventoPush(tipo, detalhe) {
    if (tipo === 'driver.shift_alert' && detalhe && DETALHES_ALERTA[detalhe]) return DETALHES_ALERTA[detalhe];
    return textoConhecido(TIPOS_EVENTO_PUSH, tipo);
}
export function rotuloDetalheAlerta(detalhe) {
    return textoConhecido(DETALHE_LIMITE, detalhe);
}

// §1.7 — estados, vazios, erros e negativos.
export const CARREGANDO = {
    turnos: 'Carregando turnos…',
    horas: 'Carregando horas…',
    escala: 'Carregando escala…',
    alteracoes: 'Carregando alterações recentes…',
};
export const VAZIOS = {
    semana: 'Nenhum turno agendado para esta semana.',
    intervalos: 'Nenhum intervalo registrado neste período.',
    disponibilidade: 'Nenhum horário definido para esta semana.',
    afastamentos: 'Nenhum afastamento ou exceção registrado.',
    sem_motorista: 'Selecione um motorista para ver turnos, horas e escala.',
    alteracoes: 'Nenhuma alteração registrada ainda.',
};
export const ERROS_CARGA = {
    turnos: 'Não foi possível carregar os turnos.',
    horas: 'Não foi possível carregar as horas.',
    escala: 'Não foi possível carregar a escala.',
    alteracoes: 'Não foi possível carregar as alterações recentes.',
};
export const ERRO_LEITURA_403 = 'Você não tem permissão para ver os turnos e horas.';
export const ERRO_ESCRITA_403 = 'Você não tem permissão para alterar turnos e escala. Peça a um gestor da sua organização.';
export const ERROS_404 = {
    motorista: 'Motorista não encontrado.',
    turno: 'Turno não encontrado.',
    pedido: 'Pedido não encontrado.',
};
export const ERRO_409_TURNO = 'O turno mudou enquanto você editava. Recarregue antes de tentar novamente.';
export const ERRO_409_PEDIDO = 'Este pedido mudou enquanto você editava. Recarregue antes de tentar novamente.';
export const ERRO_422_GERAL = 'Não foi possível salvar. Corrija os campos destacados.';
export const ERRO_429 = 'Muitas tentativas. Aguarde um momento e tente novamente.';
export const ERRO_503 = 'Não foi possível concluir a ação agora. Tente novamente em instantes.';
export const ERRO_SALVAR = 'Não foi possível salvar. Tente novamente.';
export const ERRO_CARREGAR_GENERICO = 'Não foi possível carregar os dados. Tente novamente.';
export const RECARREGAR = 'Recarregar';
export const TENTAR_NOVAMENTE = 'Tentar novamente';
export const ATUALIZAR = 'Atualizar';
export const ACOES_DIALOGO = {
    cancelar: 'Cancelar',
    salvar: 'Salvar alterações',
    criando: 'Criando…',
    salvando: 'Salvando…',
    excluir: 'Excluir turno',
    adicionar: 'Adicionar turno',
};

export function textoRetryAfter(retryAfterSec) {
    const n = Number.isFinite(Number(retryAfterSec)) ? Math.trunc(Number(retryAfterSec)) : 0;
    if (n < 1) return null;
    return `Tentar novamente em ${n} s`;
}

export function textoMuitasTentativas(retryAfterSec) {
    const extra = textoRetryAfter(retryAfterSec);
    return extra ? `${ERRO_429} ${extra}` : ERRO_429;
}

export function mensagemErroCarga(painel) {
    return ERROS_CARGA[painel] ?? ERRO_CARREGAR_GENERICO;
}

/**
 * Traduz um status HTTP/erro do BFF para o literal do adendo §1.7.
 * `contexto`: 'leitura' | 'acao' | 'escala' (409 de pedido); `recurso`: 404.
 */
export function mensagemErro(status, { contexto = 'acao', codigo = null, recurso = 'turno', retryAfterSec = null } = {}) {
    if (codigo === 'modulo_desativado') return S12_TITULO;
    const s = Number(status);
    if (s === 403) return contexto === 'leitura' ? ERRO_LEITURA_403 : ERRO_ESCRITA_403;
    if (s === 404) return ERROS_404[recurso] ?? ERROS_404.turno;
    if (s === 409) return contexto === 'escala' || recurso === 'pedido' ? ERRO_409_PEDIDO : ERRO_409_TURNO;
    if (s === 422) return ERRO_422_GERAL;
    if (s === 429) return textoMuitasTentativas(retryAfterSec);
    if (s === 503) return ERRO_503;
    if (s === 0 || s >= 500) return ERRO_SALVAR;
    return contexto === 'leitura' ? ERRO_CARREGAR_GENERICO : ERRO_SALVAR;
}

// §1.7 exemplos de mensagens por campo (422 do contrato).
export const ERROS_CAMPO = {
    inicio: 'Informe a data e hora de início.',
    fim: 'Informe a data e hora de fim.',
    ordem: 'O horário final deve ser depois do horário inicial.',
    hora: 'Informe um horário válido (HH:MM).',
    dia: 'Escolha um dia da semana.',
};

// §1.2–1.5 títulos/corpos de confirmação e sucessos (literais do adendo).
export const CONFIRMACOES = {
    iniciarIntervalo: (motorista) => `Iniciar intervalo para ${motorista}?`,
    encerrarIntervalo: (motorista) => `Encerrar intervalo de ${motorista}?`,
    excluirTurno: 'Excluir turno?',
    excluirTurnoCorpo: 'Tem certeza de que deseja excluir este turno? Esta ação não pode ser desfeita.',
    recusarHorarios: 'Recusar estes horários?',
    recusarHorariosCorpo:
        'O motorista verá o pedido como recusado no aplicativo do motorista. Envie uma mensagem para explicar o motivo.',
    aprovarAfastamento: 'Aprovar afastamento?',
    aprovarAfastamentoCorpo: 'O motorista verá o afastamento como aprovado no aplicativo do motorista.',
    recusarAfastamento: 'Recusar afastamento?',
    recusarAfastamentoCorpo:
        'O motorista verá o afastamento como recusado no aplicativo do motorista. Envie uma mensagem para explicar o motivo.',
    excluirExcecao: 'Excluir exceção?',
    excluirExcecaoCorpo: 'Tem certeza de que deseja remover esta exceção?',
};
export const SUCESSOS = {
    turnoCriado: 'Turno criado.',
    turnoAtualizado: 'Turno atualizado.',
    turnoExcluido: 'Turno excluído.',
    escalaCriada: 'Escala recorrente criada.',
    intervaloIniciado: 'Intervalo iniciado.',
    intervaloEncerrado: 'Intervalo encerrado.',
    horariosAprovados: 'Horários aprovados.',
    horariosRecusados: 'Horários recusados.',
    afastamentoAprovado: 'Afastamento aprovado.',
    afastamentoRecusado: 'Afastamento recusado.',
    excecaoRemovida: 'Exceção removida.',
};

// ---------- formatadores (DD-09: sem fuso do navegador, sem cálculo de negócio) ----------

const NAO_INFORMADO = 'Não informado';

function textoConhecido(mapa, valor) {
    const chave = typeof valor === 'string' ? valor.trim().toLowerCase() : valor;
    if (chave !== null && chave !== undefined && Object.prototype.hasOwnProperty.call(mapa, chave)) return mapa[chave];
    return 'Outro';
}

/** `YYYY-MM-DD` (sem fuso) → `dd/mm/aaaa`; ausente/inválido → "Não informado". */
export function formatarData(valor) {
    if (valor === null || valor === undefined || valor === '') return NAO_INFORMADO;
    const s = String(valor).trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (!m) return NAO_INFORMADO;
    const [, a, mes, d] = m;
    const dia = Number(d);
    const mm = Number(mes);
    if (mm < 1 || mm > 12 || dia < 1 || dia > 31) return NAO_INFORMADO;
    return `${d}/${mes}/${a}`;
}

/** `HH:MM`/`HH:MM:SS` → `HH:MM`; ausente/inválido → "Não informado". */
export function formatarHora(valor) {
    if (valor === null || valor === undefined || valor === '') return NAO_INFORMADO;
    const s = String(valor).trim();
    const m = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(s);
    if (!m) return NAO_INFORMADO;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h > 23 || min > 59) return NAO_INFORMADO;
    return `${m[1]}:${m[2]}`;
}

/** `YYYY-MM-DDTHH:MM…` → `dd/mm/aaaa hh:mm` sem conversão para o fuso do navegador. */
export function formatarInstante(valor, fuso = null) {
    if (valor === null || valor === undefined || valor === '') return NAO_INFORMADO;
    const s = String(valor).trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(s);
    if (!m) return NAO_INFORMADO;
    const data = formatarData(`${m[1]}-${m[2]}-${m[3]}`);
    const hora = formatarHora(`${m[4]}:${m[5]}`);
    if (data === NAO_INFORMADO || hora === NAO_INFORMADO) return NAO_INFORMADO;
    return fuso ? `${data} ${hora} (${fuso})` : `${data} ${hora}`;
}

/** Segundos → `Xh Ymin` ou `N min` (só formatação; nunca arredonda regra de negócio). */
export function formatarDuracao(segundos) {
    if (segundos === null || segundos === undefined || segundos === '') return NAO_INFORMADO;
    const n = Number(segundos);
    if (!Number.isFinite(n) || n < 0) return NAO_INFORMADO;
    const totalMin = Math.floor(n / 60);
    if (totalMin < 60) return `${totalMin} min`;
    const horas = Math.floor(totalMin / 60);
    const minutos = totalMin % 60;
    return `${horas}h ${minutos}min`;
}

/** Faixa `{ inicio, fim }` ou (inicio, fim) → `08:00–17:00`; ausente → "Não informado". */
export function formatarFaixaHorario(inicio, fim) {
    if (inicio && typeof inicio === 'object') {
        fim = inicio.fim ?? inicio.fim_em ?? inicio.end;
        inicio = inicio.inicio ?? inicio.inicio_em ?? inicio.start;
    }
    const a = formatarHora(inicio);
    const b = formatarHora(fim);
    if (a === NAO_INFORMADO || b === NAO_INFORMADO) return NAO_INFORMADO;
    return `${a}–${b}`;
}

// §1.7 — lista de termos proibidos em texto visível (auditoria/evidência).
export const TEXTOS_PROIBIDOS = [
    'Fleet-Ops',
    'Fleetbase',
    'Navigator',
    'Scheduler',
    'Shifts',
    'Shift',
    'Schedule',
    'OnBreak',
    'On Break',
    'Break',
    'Hours of Service',
    'HOS',
    'Time Off',
    'Availability',
    'Upcoming Shifts',
    'Driver Hours',
    'Compliance Status',
    'Compliant',
    'At Limit',
    'Approaching Limit',
    'One-off',
    'Recurring',
    'Approve',
    'Decline',
    'Submit Request',
    'Toggle',
    'Switch',
    'Enabled',
    'Disabled',
    'Pausa',
    'em_andamento',
    'on_shift',
    'upcoming',
    'in_progress',
    'driving_week',
    'us_fmcsa',
    'pendente',
    'aprovado',
    'scheduled',
    'cancelled',
    'modulo_desativado',
    'forbidden_role',
];

// Slugs que também são palavras do PT-BR em frases aprovadas pelo adendo
// ("Afastamento aprovado.", "Pendente"): só acusam quando aparecem como slug
// isolado (texto inteiro) ou em contexto de código (aspas/chaves/`=`/`:`).
const TERMOS_AMBIGUOS_PT = new Set(['pendente', 'aprovado']);

export function encontrarTextosProibidos(texto) {
    const s = String(texto ?? '');
    return TEXTOS_PROIBIDOS.filter((termo) => {
        const escapado = termo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (TERMOS_AMBIGUOS_PT.has(termo)) {
            if (s.trim() === termo) return true;
            return new RegExp(`["'\`\\[{(:=]\\s*${escapado}(?![A-Za-zÀ-ÿ0-9_])`).test(s);
        }
        // palavra inteira: "aprovado" (slug) não pode casar com "aprovados" (PT-BR)
        return new RegExp(`(?<![A-Za-zÀ-ÿ0-9_])${escapado}(?![A-Za-zÀ-ÿ0-9_])`).test(s);
    });
}

// ---------- cliente same-origin do BFF p4204-v1 (§5) ----------

export class ErroP4204 extends Error {
    constructor(status, codigo, mensagem, erros = null, retryAfterSec = null) {
        super(mensagem);
        this.name = 'ErroP4204';
        this.status = Number(status) || 0;
        this.codigo = codigo ?? null;
        this.erros = erros && typeof erros === 'object' ? erros : null;
        this.retryAfterSec = retryAfterSec ?? null;
    }
}

/**
 * Só aceita caminho under `/api/v1/expedicao/turnos` (allowlist fechada do
 * BFF, §5.1). Rejeita URL absoluta, `..`, `//` e query/hash embutidos.
 */
export function caminhoTurnosP4204(caminho) {
    const s = String(caminho ?? '');
    if (!s.startsWith(P4204_BFF_BASE)) return null;
    const resto = s.slice(P4204_BFF_BASE.length);
    if (resto && !resto.startsWith('/')) return null;
    if (s.includes('?') || s.includes('#') || s.includes('..') || s.includes('//')) return null;
    if (!/^[A-Za-z0-9/_-]*$/.test(resto)) return null;
    return s;
}

export function montarQueryP4204(parametros) {
    if (!parametros || typeof parametros !== 'object') return '';
    const partes = [];
    for (const chave of Object.keys(parametros).sort()) {
        const valor = parametros[chave];
        if (valor === null || valor === undefined || valor === '') continue;
        partes.push(`${encodeURIComponent(chave)}=${encodeURIComponent(String(valor))}`);
    }
    return partes.length ? `?${partes.join('&')}` : '';
}

export function gerarIdempotencyKeyP4204() {
    try {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    } catch {
        // fallback abaixo
    }
    return `p4204-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function csrfP4204(ctx) {
    const token = ctx?.csrf_token ?? ctx?.csrfToken ?? (typeof window !== 'undefined' ? window.__NEXUS_CONTEXT__?.csrf_token : null);
    return typeof token === 'string' && token ? token : null;
}

function lerRetryAfter(resposta) {
    const bruto = resposta?.headers?.get?.('retry-after') ?? null;
    if (bruto === null || bruto === undefined || bruto === '') return null;
    const n = Number(bruto);
    if (!Number.isFinite(n)) return null;
    const inteiro = Math.trunc(n);
    return inteiro >= 1 ? inteiro : null;
}

/**
 * Requisição same-origin ao BFF `/api/v1/expedicao/turnos/**` (§5):
 * sessão por cookie (`credentials: same-origin`), sem cache, CSRF em
 * POST/PATCH/PUT/DELETE, `Idempotency-Key` obrigatória em toda mutação
 * (gerada quando ausente), `Accept: application/json` e corpo JSON.
 * Erros viram `ErroP4204` com o literal PT-BR do adendo §1.7.
 */
export async function requisitarP4204(caminho, { method = 'GET', query = null, body = null, ctx = null, idempotencyKey = null, contexto = 'acao', recurso = 'turno' } = {}) {
    const metodo = String(method || 'GET').toUpperCase();
    const base = caminhoTurnosP4204(caminho);
    if (!base) throw new ErroP4204(400, 'invalid_request', ERRO_CARREGAR_GENERICO);
    const url = `${base}${montarQueryP4204(query)}`;
    const headers = { Accept: 'application/json' };
    const opcoes = { method: metodo, credentials: 'same-origin', cache: 'no-store', headers };
    const mutacao = metodo !== 'GET';
    if (mutacao) {
        if (body !== null && body !== undefined) {
            headers['Content-Type'] = 'application/json';
            opcoes.body = JSON.stringify(body);
        }
        const token = csrfP4204(ctx);
        if (token) headers['X-CSRF-Token'] = token;
        headers['Idempotency-Key'] = idempotencyKey || gerarIdempotencyKeyP4204();
    }
    let resposta;
    try {
        resposta = await fetch(url, opcoes);
    } catch {
        throw new ErroP4204(0, 'unavailable', mensagemErro(0, { contexto: mutacao ? 'acao' : 'leitura', recurso }));
    }
    if (resposta.status === 204) return { data: null, meta: null, status: 204, replayed: false };
    let corpo = null;
    try {
        corpo = await resposta.json();
    } catch {
        corpo = null;
    }
    if (!resposta.ok) {
        const erro = corpo && typeof corpo === 'object' ? corpo : {};
        const codigo = typeof erro.codigo === 'string' ? erro.codigo : null;
        const retryAfterSec = lerRetryAfter(resposta);
        const mensagem = mensagemErro(resposta.status, {
            contexto: codigo === 'modulo_desativado' ? 'leitura' : contexto,
            codigo,
            recurso,
            retryAfterSec,
        });
        throw new ErroP4204(resposta.status, codigo, mensagem, erro.erros ?? null, retryAfterSec);
    }
    const envelope = corpo && typeof corpo === 'object' ? corpo : {};
    return {
        data: envelope.data ?? null,
        meta: envelope.meta ?? null,
        status: resposta.status,
        replayed: resposta.headers?.get?.('idempotency-replayed') === 'true',
    };
}

export const DICIONARIO_P4204 = {
    titulo: TITULO_TELA,
    subtitulo: SUBTITULO_TELA,
    secoes: {
        turnos: TITULO_SECAO_TURNOS,
        horas: TITULO_SECAO_HORAS,
        intervalos: TITULO_SECAO_INTERVALOS,
        escala: TITULO_SECAO_ESCALA,
        alteracoes: TITULO_SECAO_ALTERACOES,
    },
    statusTurno: STATUS_TURNO,
    statusIntervalo: STATUS_INTERVALO,
    origemIntervalo: ORIGEM_INTERVALO,
    regrasJornada: REGRAS_JORNADA,
    situacaoJornada: SITUACAO_JORNADA,
    blocosHoras: BLOCOS_HORAS,
    segmentoJornada: SEGMENTO_JORNADA,
    diasLongo: DIAS_SEMANA_LONGO,
    diasCurto: DIAS_SEMANA_CURTO,
    statusPedido: STATUS_PEDIDO,
    recorrencia: RECORRENCIA,
    statusEscala: STATUS_ESCALA,
    acoesAuditoria: ACOES_AUDITORIA,
    atoresAuditoria: ATORES_AUDITORIA,
    tiposEventoPush: TIPOS_EVENTO_PUSH,
    detalhesAlerta: DETALHES_ALERTA,
    detalheLimite: DETALHE_LIMITE,
    carregando: CARREGANDO,
    vazios: VAZIOS,
    errosCarga: ERROS_CARGA,
    erros404: ERROS_404,
    errosCampo: ERROS_CAMPO,
    confirmacoes: CONFIRMACOES,
    sucessos: SUCESSOS,
};
