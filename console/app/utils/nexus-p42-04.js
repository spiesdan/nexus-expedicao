/* Modificado/adicionado pela Expedição Nexus em 2027-01-01 (P4.2-04 UI — Turnos e horas). */
/**
 * Dicionário PT-BR, formatadores e cliente same-origin da P4.2-04 (console
 * "Turnos e horas"). Fonte única dos textos visíveis: adendo Design/UX Rev. 2
 * (`gates/p4-2-04-adendo-design-ux-turnos-horas-20270101.md`, sha256
 * c71226a0…). Nenhum rótulo é inventado; chave desconhecida cai em "Outro" ou
 * é omitida, nunca no slug/código cru (DD-06).
 *
 * Contrato `p4204-v1` (head abda8eec…): BFF same-origin
 * `/api/v1/expedicao/turnos/**`, sessão + CSRF + Idempotency-Key. O servidor é
 * a verdade (DD-03): status, segundos, contagens, situação e fuso vêm do
 * servidor; o cliente só formata, sem soma/média/limite/arredondamento.
 */

export const FLAG_TURNOS = 'p4_2_04_turnos';
export const P4204_BFF_BASE = '/api/v1/expedicao/turnos';
export const CONTRATO_P4204 = 'p4204-v1';
export const CONSOLE_CONTEXT_URL = '/api/v1/expedicao/console/context';
export const DRIVERS_URL = '/api/v1/expedicao/drivers';
export const LIMITE_AUDITORIA_MIN = 1;
export const LIMITE_AUDITORIA_MAX = 200;
export const LIMITE_AUDITORIA_PADRAO = 50;
export const FUSO_PADRAO = 'America/Sao_Paulo';
export const TZ_INVALIDA = 'Não informado';

export const TITULO_TELA = 'Turnos e horas';
export const SUBTITULO_TELA = 'Turnos, intervalos, horas trabalhadas e disponibilidade da equipe.';
export const TITULO_SECAO_TURNOS = 'Turnos';
export const TITULO_PAINEL_TURNOS = 'Próximos turnos';
export const TITULO_ABA_HORAS = 'Horas';
export const TITULO_SECAO_HORAS = 'Horas de serviço';
export const SUBTITULO_SECAO_HORAS = 'Horas trabalhadas e registros do motorista no período.';
export const TITULO_SECAO_INTERVALOS = 'Intervalos';
export const SUBTITULO_SECAO_INTERVALOS = 'Intervalos do motorista e histórico recente.';
export const TITULO_SECAO_ESCALA = 'Escala';
export const SUBTITULO_SECAO_ESCALA = 'Horários em que o motorista pode trabalhar e afastamentos.';
export const TITULO_SECAO_ALTERACOES = 'Alterações recentes';
export const TEXTO_AUDITORIA_SOMENTE_LEITURA =
    'Registro somente leitura: as alterações são registradas em sequência e não podem ser editadas nem excluídas. Mostra apenas alterações desta organização.';

export const AVISO_SOMENTE_LEITURA = 'Você tem acesso de leitura. Só um gestor pode alterar turnos, intervalos e escala.';
export const AJUDA_INICIAR_INTERVALO = 'O motorista continua online e compartilhando a localização, mas não recebe novos pedidos enquanto o intervalo estiver aberto.';
export const AJUDA_ENCERRAR_INTERVALO = 'O motorista volta a ficar disponível para novos pedidos.';
export const AJUDA_CANCELAR_INTERVALO = 'O intervalo aberto será cancelado e deixará de aparecer na lista. O motorista volta a ficar disponível para novos pedidos.';
export const TEXTO_PEDIDO_HORARIOS =
    'O motorista pediu estes horários pelo aplicativo do motorista. Aprove para que passem a ser os horários planejados, ou recuse para manter os horários atuais.';
export const TEXTO_PEDIDO_RECUSADO = 'Você recusou os horários que o motorista pediu por último.';
export const AVISO_EDITAR_HORARIOS = 'Defina os horários em que o motorista pode trabalhar em cada dia da semana.';
export const AVISO_SUBSTITUIR_ESCALA = 'Salvar substitui a escala semanal atual e descarta qualquer pedido do motorista.';
export const AVISO_PUBLICAR_TURNO = 'O turno fica visível no aplicativo do motorista.';
export const TEXTO_RESUMO_NOTA = 'Planejado: soma dos turnos não cancelados no período. Trabalhado: soma das jornadas. Intervalos: soma dos intervalos.';
export const TEXTO_FUSO_FORMULARIO = (timezone) => `Horário no fuso da organização (${timezone || FUSO_PADRAO}).`;

export const TITULO_DISPO = 'Horas em que o motorista pode trabalhar';
export const TITULO_AFASTAMENTOS = 'Afastamentos e exceções';
export const TITULO_JORNADAS = 'Jornadas registradas';
export const TITULO_RESUMO = 'Resumo do período';
export const TITULO_SITUACAO = 'Situação da jornada';
export const TITULO_TURNOS_PERIODO = 'Turnos no período';
export const TITULO_JORNADAS_PERIODO = 'Jornadas no período';
export const TITULO_JORNADA = 'Jornada';
export const TITULO_RESUMO_JORNADA = 'Sem jornada em andamento';
export const TITULO_EM_JORNADA = 'Em jornada desde';
export const TITULO_INTERVALO_ATUAL = 'Em intervalo desde';

// S-12 — módulo desligado (rota direta; sem dado/exemplo/filtro/CTA).
export const S12_TITULO = 'Este recurso não está ativado para esta organização.';
export const S12_DESCRICAO = 'Fale com o administrador da sua organização para ativar este recurso.';

// §1.1 — status do turno (UI usa `status` do servidor; aliases só por robustez).
const STATUS_TURNO = {
    agendado: 'Agendado',
    em_andamento: 'Em andamento',
    concluido: 'Concluído',
    cancelado: 'Cancelado',
    // aliases v3/Fleet-Ops que podem chegar em payloads antigos (DD-03 usa `status`)
    upcoming: 'Agendado',
    scheduled: 'Agendado',
    on_shift: 'Em andamento',
    in_progress: 'Em andamento',
    done: 'Concluído',
    completed: 'Concluído',
    cancelled: 'Cancelado',
    canceled: 'Cancelado',
};
export function rotuloStatusTurno(valor) {
    return textoConhecido(STATUS_TURNO, valor);
}
export function rotuloPublicacao(publicadoEm) {
    return publicadoEm ? 'Publicado' : 'Não publicado';
}
export function turnoPublicado(turno) {
    return Boolean(turno && turno.publicado_em);
}

// §1.2 — intervalo (OnBreak).
const STATUS_INTERVALO = { aberto: 'Em andamento', encerrado: 'Encerrado' };
const ORIGEM = { app: 'Aplicativo do motorista', console: 'Console' };
export function rotuloStatusIntervalo(valor) {
    return textoConhecido(STATUS_INTERVALO, valor);
}
export function rotuloOrigem(valor) {
    return textoConhecido(ORIGEM, valor);
}
export const rotuloOrigemIntervalo = rotuloOrigem;
export const rotuloOrigemJornada = rotuloOrigem;

// §1.3 — horas / jornada (v1: fatos + situação; rótulos de regra reservados v2).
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
export const DIAS_SEMANA_LONGO = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];
export const DIAS_SEMANA_CURTO = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
export const MESES_PT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const DIA_SEM_DEFINICAO = '—';
export const ROTULO_LEITOR_SEM_HORARIO = 'Sem horário definido';
export const ROTULO_LEITOR_SEM_DURACAO = 'Sem duração prevista';
export const DIA_FOLGA = 'Folga';
export const OPCOES_DIA = [
    { valor: 'nao_definido', rotulo: 'Não definido' },
    { valor: 'disponivel', rotulo: 'Disponível' },
    { valor: 'folga', rotulo: 'Folga' },
];

const STATUS_PEDIDO = { pendente: 'Pendente', recusado: 'Recusado' };
export function rotuloStatusPedido(valor) {
    return textoConhecido(STATUS_PEDIDO, valor);
}
const STATUS_AFASTAMENTO = { pendente: 'Pendente', aprovado: 'Aprovado', recusado: 'Recusado', cancelado: 'Cancelado' };
export function rotuloStatusAfastamento(valor) {
    return textoConhecido(STATUS_AFASTAMENTO, valor);
}
const RECORRENCIA = { diaria: 'Diária', semanal: 'Semanal', mensal: 'Mensal' };
export function rotuloRecorrencia(valor) {
    return textoConhecido(RECORRENCIA, valor);
}
const STATUS_ESCALA = { rascunho: 'Rascunho', ativa: 'Ativa', arquivada: 'Arquivada' };
export function rotuloStatusEscala(valor) {
    return textoConhecido(STATUS_ESCALA, valor);
}

// §1.6 — auditoria / eventos (16 emitidas em v1 + 3 reservadas).
const ACOES_AUDITORIA = {
    'turno.criado': 'Turno criado',
    'turno.atualizado': 'Turno atualizado',
    'turno.publicado': 'Turno publicado',
    'turno.cancelado': 'Turno cancelado',
    'turno.excluido': 'Turno excluído',
    'turno.visto': 'Turno visto',
    'intervalo.iniciado': 'Intervalo iniciado',
    'intervalo.encerrado': 'Intervalo encerrado',
    'intervalo.cancelado': 'Intervalo cancelado',
    'jornada.iniciada': 'Jornada iniciada',
    'jornada.encerrada': 'Jornada encerrada',
    'escala.recorrente_criada': 'Escala recorrente criada',
    'escala.horarios_atualizados': 'Horários atualizados',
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
const RECURSOS_AUDITORIA = {
    turno: 'Turno',
    motorista: 'Motorista',
    intervalo: 'Intervalo',
    jornada: 'Jornada',
    disponibilidade: 'Escala',
    escala: 'Escala',
    ausencia: 'Afastamento',
    afastamento: 'Afastamento',
};
export function rotuloRecursoAuditoria(recurso) {
    return textoConhecido(RECURSOS_AUDITORIA, recurso);
}
const TIPOS_EVENTO_PUSH = {
    'driver.shift_changed': 'Turno alterado',
    'driver.shift_alert': 'Alerta de jornada',
    shift_starting: 'Turno começando',
};
const DETALHES_ALERTA = { break_due: 'Intervalo próximo do limite', limit_reached: 'Limite atingido' };
const DETALHE_LIMITE = { break: 'Intervalo', day: 'Direção do dia', duty: 'Jornada' };
export function rotuloEventoPush(tipo, detalhe) {
    if (tipo === 'driver.shift_alert' && detalhe && DETALHES_ALERTA[detalhe]) return DETALHES_ALERTA[detalhe];
    return textoConhecido(TIPOS_EVENTO_PUSH, tipo);
}
export function rotuloDetalheAlerta(detalhe) {
    return textoConhecido(DETALHE_LIMITE, detalhe);
}

// §1.7 — estados, vazios, erros e literais de ação.
export const CARREGANDO = {
    turnos: 'Carregando turnos…',
    horas: 'Carregando horas…',
    jornadas: 'Carregando jornadas…',
    intervalos: 'Carregando intervalos…',
    escala: 'Carregando escala…',
    afastamentos: 'Carregando afastamentos…',
    alteracoes: 'Carregando alterações recentes…',
    motoristas: 'Carregando motoristas…',
};
export const VAZIOS = {
    semana: 'Nenhum turno agendado para esta semana.',
    intervalos: 'Nenhum intervalo registrado neste período.',
    jornadas: 'Nenhuma jornada registrada neste período.',
    disponibilidade: 'Nenhum horário definido para esta semana.',
    afastamentos: 'Nenhum afastamento ou exceção registrado.',
    sem_motorista: 'Selecione um motorista para ver turnos, horas e escala.',
    sem_motoristas: 'Nenhum motorista cadastrado nesta organização.',
    alteracoes: 'Nenhuma alteração registrada ainda.',
};
export const ERROS_CARGA = {
    turnos: 'Não foi possível carregar os turnos.',
    horas: 'Não foi possível carregar as horas.',
    jornadas: 'Não foi possível carregar as jornadas.',
    intervalos: 'Não foi possível carregar os intervalos.',
    escala: 'Não foi possível carregar a escala.',
    afastamentos: 'Não foi possível carregar os afastamentos.',
    alteracoes: 'Não foi possível carregar as alterações recentes.',
};
export const ERRO_LEITURA_403 = 'Você não tem permissão para ver os turnos e horas.';
export const ERRO_ESCRITA_403 = 'Você não tem permissão para alterar turnos e escala. Peça a um gestor da sua organização.';
export const ERRO_SESSAO = 'Sua sessão expirou. Entre novamente.';
export const ERRO_CSRF = 'Não foi possível validar sua sessão. Recarregue a página e tente novamente.';
export const ERRO_ACAO_RECARREGAR = 'Não foi possível concluir a ação. Recarregue a página e tente novamente.';
export const ERRO_CARGA_ATUALIZE = 'Não foi possível carregar. Atualize a página.';
export const ERRO_ACAO_ATUALIZE = 'Não foi possível concluir a ação. Atualize a página.';
export const ERRO_CONTEUDO_GRANDE = 'O conteúdo enviado é grande demais.';
export const ERROS_404 = {
    motorista: 'Motorista não encontrado.',
    turno: 'Turno não encontrado.',
    intervalo: 'Intervalo não encontrado.',
    jornada: 'Jornada não encontrada.',
    afastamento: 'Afastamento não encontrado.',
    pedido: 'Pedido não encontrado.',
};
export const ERRO_409_TURNO = 'O turno mudou enquanto você editava. Recarregue antes de tentar novamente.';
export const ERRO_409_PEDIDO = 'Este pedido mudou enquanto você editava. Recarregue antes de tentar novamente.';
export const ERRO_422_GERAL = 'Não foi possível salvar. Corrija os campos destacados.';
export const ERRO_429 = 'Muitas tentativas. Aguarde um momento e tente novamente.';
export const ERRO_503 = 'Não foi possível concluir a ação agora. Tente novamente em instantes.';
export const ERRO_503_CARGA = 'Não foi possível carregar agora. Tente novamente em instantes.';
export const ERRO_SALVAR = 'Não foi possível salvar. Tente novamente.';
export const ERRO_CARREGAR_GENERICO = ERRO_503_CARGA;
export const RECARREGAR = 'Recarregar';
export const TENTAR_NOVAMENTE = 'Tentar novamente';
export const ATUALIZAR = 'Atualizar';
export const ACOES_DIALOGO = {
    cancelar: 'Cancelar',
    voltar: 'Voltar',
    salvar: 'Salvar alterações',
    criando: 'Criando…',
    salvando: 'Salvando…',
    adicionar: 'Adicionar turno',
    criarTurno: 'Criar turno',
    editar: 'Editar turno',
    excluir: 'Excluir turno',
};
export const ACOES_TURNO = {
    menu: 'Ações do turno',
    editar: 'Editar turno',
    publicar: 'Publicar turno',
    iniciar: 'Iniciar turno',
    concluir: 'Concluir turno',
    cancelar: 'Cancelar turno',
};
export const ACOES_INTERVALO = {
    iniciar: 'Iniciar intervalo',
    encerrar: 'Encerrar intervalo',
    cancelar: 'Cancelar intervalo',
};
export const ACOES_JORNADA = {
    iniciar: 'Iniciar jornada',
    encerrar: 'Encerrar jornada',
};
export const ACOES_ESCALA = {
    editarHorarios: 'Editar horários',
    salvarHorarios: 'Salvar horários',
    aprovarHoras: 'Aprovar horas',
    recusar: 'Recusar',
    recusarHorarios: 'Recusar horários',
    adicionarAfastamento: 'Adicionar afastamento',
    adicionando: 'Adicionando…',
    aprovarAfastamento: 'Aprovar afastamento',
    recusarAfastamento: 'Recusar afastamento',
    cancelarAfastamento: 'Cancelar afastamento',
};

export const CONFIRMACOES = {
    publicarTurno: 'Publicar turno?',
    publicarTurnoCorpo: 'O turno passará a aparecer para o motorista no aplicativo do motorista.',
    iniciarTurno: 'Iniciar turno?',
    iniciarTurnoCorpo: 'O turno passará para Em andamento.',
    concluirTurno: 'Concluir turno?',
    concluirTurnoCorpo: 'O turno passará para Concluído. Esta ação não pode ser desfeita.',
    cancelarTurno: 'Cancelar turno?',
    cancelarTurnoCorpo: 'O turno será cancelado e não poderá ser reaberto. Se estiver publicado, o motorista verá o turno como cancelado no aplicativo do motorista.',
    iniciarIntervalo: (motorista) => `Iniciar intervalo para ${motorista}?`,
    encerrarIntervalo: (motorista) => `Encerrar intervalo de ${motorista}?`,
    cancelarIntervalo: 'Cancelar intervalo?',
    cancelarIntervaloCorpo: AJUDA_CANCELAR_INTERVALO,
    iniciarJornada: (motorista) => `Iniciar jornada para ${motorista}?`,
    iniciarJornadaCorpo: 'A jornada será registrada com início agora.',
    encerrarJornada: (motorista) => `Encerrar jornada de ${motorista}?`,
    encerrarJornadaCorpo: 'A jornada em andamento será encerrada agora.',
    aprovarHoras: 'Aprovar estes horários?',
    aprovarHorasCorpo: 'Os horários pedidos pelo motorista passarão a ser os horários planejados.',
    recusarHorarios: 'Recusar estes horários?',
    recusarHorariosCorpo: 'O motorista verá o pedido como recusado no aplicativo do motorista.',
    aprovarAfastamento: 'Aprovar afastamento?',
    aprovarAfastamentoCorpo: 'O motorista verá o afastamento como aprovado no aplicativo do motorista.',
    recusarAfastamento: 'Recusar afastamento?',
    recusarAfastamentoCorpo: 'O motorista verá o afastamento como recusado no aplicativo do motorista.',
    cancelarAfastamento: 'Cancelar afastamento pendente?',
    cancelarAfastamentoCorpo: 'O afastamento pendente será cancelado e continuará registrado como Cancelado. O motorista verá o afastamento como cancelado no aplicativo do motorista.',
};
export const SUCESSOS = {
    turnoCriado: 'Turno criado.',
    turnoAtualizado: 'Turno atualizado.',
    turnoPublicado: 'Turno publicado.',
    turnoIniciado: 'Turno iniciado.',
    turnoConcluido: 'Turno concluído.',
    turnoCancelado: 'Turno cancelado.',
    intervaloIniciado: 'Intervalo iniciado.',
    intervaloEncerrado: 'Intervalo encerrado.',
    intervaloCancelado: 'Intervalo cancelado.',
    jornadaIniciada: 'Jornada iniciada.',
    jornadaEncerrada: 'Jornada encerrada.',
    horariosAtualizados: 'Horários atualizados.',
    horariosAprovados: 'Horários aprovados.',
    horariosRecusados: 'Horários recusados.',
    afastamentoAdicionado: 'Afastamento adicionado.',
    afastamentoAprovado: 'Afastamento aprovado.',
    afastamentoRecusado: 'Afastamento recusado.',
    afastamentoCancelado: 'Afastamento cancelado.',
};

// §1.7 — mensagens de campo/afastamento etc.
export const MENSAGENS_CAMPO = {
    inicio: 'Informe a data e hora de início.',
    fim: 'Informe a data e hora de fim.',
    ordem: 'O horário final deve ser depois do horário inicial.',
    duracao_max: 'A duração não pode passar de 24 horas.',
    hora: 'Informe um horário válido (HH:MM).',
    titulo: 'O título deve ter no máximo 120 caracteres.',
    notas: 'As observações devem ter no máximo 500 caracteres.',
    motivo: 'O motivo deve ter no máximo 200 caracteres.',
    duracao_prevista: 'A duração prevista deve ser de 1 a 240 minutos.',
    data_ordem: 'A data final deve ser igual ou posterior à data inicial.',
    afastamento_max: 'O afastamento não pode passar de 60 dias.',
    semanal: 'Escolha uma opção para cada dia da semana.',
    horario_inicio_fim: 'Informe os horários de início e fim.',
    invalido: 'Valor inválido.',
};
export const ERROS_CAMPO = MENSAGENS_CAMPO;

const MAPA_409 = {
    conflito_de_versao: ERRO_409_TURNO,
    turno_sobreposto: 'Este turno se sobrepõe a outro turno do motorista. Ajuste os horários.',
    transicao_invalida: 'Não é possível fazer essa alteração no estado atual do turno. Atualize a página.',
    intervalo_aberto: 'O motorista já está em intervalo.',
    intervalo_sobreposto: 'Este intervalo se sobrepõe a outro intervalo do motorista. Ajuste os horários.',
    intervalo_encerrado: 'Este intervalo já foi encerrado. Atualize a página.',
    jornada_aberta: 'O motorista já está em jornada.',
    jornada_sobreposta: 'Esta jornada se sobrepõe a outra jornada do motorista. Ajuste os horários.',
    jornada_encerrada: 'Esta jornada já foi encerrada. Atualize a página.',
    sem_pedido_pendente: 'Não há pedido de horários pendente. Atualize a página.',
    ausencia_sobreposta: 'Este afastamento se sobrepõe a outro afastamento do motorista.',
    ausencia_ja_revisada: 'Este afastamento já foi revisado. Atualize a página.',
    idempotency_em_andamento: 'A ação ainda está sendo processada. Aguarde um momento e tente novamente.',
    idempotency_conflito: 'Não foi possível concluir a ação. Recarregue a página e tente novamente.',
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
    return ERROS_CARGA[painel] ?? ERRO_503_CARGA;
}
/** Mensagem de erro de carga considerando 401/403/404/429/503 do contrato. */
export function mensagemErroCargaP4204(painel, erro, { recurso = null } = {}) {
    const status = Number(erro?.status) || 0;
    const codigo = erro?.codigo ?? erro?.code ?? null;
    if (codigo === 'modulo_desativado') return S12_TITULO;
    if (status === 401) return ERRO_SESSAO;
    if (status === 403) return ERRO_LEITURA_403;
    if (status === 404) return ERROS_404[recurso] ?? ERROS_404.motorista;
    if (status === 429) return textoMuitasTentativas(erro?.retryAfterSec ?? erro?.retry_after_s);
    if (status === 503) return ERRO_503_CARGA;
    if (status === 0 || status >= 500) return mensagemErroCarga(painel);
    return mensagemErro(status, { contexto: 'leitura', codigo, recurso }) || mensagemErroCarga(painel);
}

/**
 * Traduz status/código do envelope flat `{error,codigo,erros}` para o literal
 * PT-BR do adendo (§1.7/§1.8). Nunca devolve `error`/`codigo`/`erros` crus.
 */
export function mensagemErro(status, { contexto = 'acao', codigo = null, recurso = 'turno', retryAfterSec = null, erros = null } = {}) {
    const s = Number(status) || 0;
    const cod = typeof codigo === 'string' ? codigo : '';
    if (cod === 'modulo_desativado') return S12_TITULO;
    if (cod === 'csrf_origin_invalido' || cod === 'csrf_token_invalido') return ERRO_CSRF;
    if (cod === 'unauthenticated' || s === 401) return ERRO_SESSAO;
    if (cod === 'forbidden_role' || s === 403) return contexto === 'leitura' ? ERRO_LEITURA_403 : ERRO_ESCRITA_403;
    if (cod === 'invalid_request' || cod === 'json_invalido') return ERRO_ACAO_RECARREGAR;
    if (cod === 'filtro_invalido' || cod === 'janela_invalida' || cod === 'cursor_invalido') return ERRO_CARGA_ATUALIZE;
    if (cod === 'payload_invalido' || s === 422) {
        return erros && typeof erros === 'object' && Object.keys(erros).length > 0 ? ERRO_422_GERAL : ERRO_422_GERAL;
    }
    if (cod === 'idempotency_key_invalida' || cod === 'content_type_invalido') return ERRO_SALVAR;
    if (cod === 'payload_muito_grande' || s === 413) return ERRO_CONTEUDO_GRANDE;
    if (cod === 'muitas_requisicoes' || s === 429) return textoMuitasTentativas(retryAfterSec);
    if (cod === 'indisponivel' || s === 503) return contexto === 'leitura' ? ERRO_503_CARGA : ERRO_503;
    if (s === 404 || cod === 'nao_encontrado') return ERROS_404[recurso] ?? ERROS_404.turno;
    if (s === 409) return MAPA_409[cod] ?? ERRO_ACAO_ATUALIZE;
    if (s === 400) return ERRO_ACAO_ATUALIZE;
    if (s >= 500 || s === 0) return contexto === 'leitura' ? ERRO_503_CARGA : ERRO_SALVAR;
    if (contexto === 'leitura') return ERRO_503_CARGA;
    return ERRO_SALVAR;
}

function semAcentos(texto) {
    return String(texto ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
}
/** Mapeia um `erros.<campo>` do 422 para o literal PT-BR do adendo. */
export function mensagemCampo(campo, motivo = '') {
    const c = String(campo ?? '').toLowerCase();
    const m = semAcentos(motivo);
    for (const literal of Object.values(MENSAGENS_CAMPO)) {
        if (String(motivo ?? '').trim() === literal) return literal;
    }
    if (c.includes('titulo')) return MENSAGENS_CAMPO.titulo;
    if (c.includes('notas')) return MENSAGENS_CAMPO.notas;
    if (c.includes('motivo')) return /long|max|200|tamanho/.test(m) || !m ? MENSAGENS_CAMPO.motivo : MENSAGENS_CAMPO.invalido;
    if (c.includes('duracao_prevista')) return MENSAGENS_CAMPO.duracao_prevista;
    if (c.includes('inicio_em') || c === 'inicio') {
        if (/ordem|depois|maior|apos|anterior/.test(m)) return MENSAGENS_CAMPO.ordem;
        if (/24|duracao|longa/.test(m)) return MENSAGENS_CAMPO.duracao_max;
        if (/inval|formato|parse/.test(m)) return MENSAGENS_CAMPO.inicio;
        return MENSAGENS_CAMPO.inicio;
    }
    if (c.includes('fim_em') || c === 'fim') {
        if (/ordem|depois|maior|apos|anterior/.test(m)) return MENSAGENS_CAMPO.ordem;
        if (/24|duracao|longa/.test(m)) return MENSAGENS_CAMPO.duracao_max;
        return MENSAGENS_CAMPO.fim;
    }
    if (c === 'de' || c === 'ate') {
        if (/60|max|long|dias/.test(m)) return MENSAGENS_CAMPO.afastamento_max;
        if (c === 'ate' && /ordem|posterior|depois|maior|anterior|antes/.test(m)) return MENSAGENS_CAMPO.data_ordem;
        if (/data|formato|inval/.test(m)) return MENSAGENS_CAMPO.invalido;
        return MENSAGENS_CAMPO.invalido;
    }
    if (c.startsWith('semanal')) {
        if (/ordem|depois|maior|apos|anterior/.test(m)) return MENSAGENS_CAMPO.ordem;
        if (/from|to|hora|horario|inicio|fim/.test(c + m)) {
            if (/formato|hh:mm|inval/.test(m)) return MENSAGENS_CAMPO.hora;
            return MENSAGENS_CAMPO.horario_inicio_fim;
        }
        return MENSAGENS_CAMPO.semanal;
    }
    if (c === 'from' || c === 'to' || c === 'hora') {
        if (/formato|hh:mm|inval/.test(m)) return MENSAGENS_CAMPO.hora;
        return MENSAGENS_CAMPO.horario_inicio_fim;
    }
    if (/24/.test(m) || c.includes('duracao')) return MENSAGENS_CAMPO.duracao_max;
    if (/60/.test(m)) return MENSAGENS_CAMPO.afastamento_max;
    if (/240/.test(m)) return MENSAGENS_CAMPO.duracao_prevista;
    if (/120/.test(m)) return MENSAGENS_CAMPO.titulo;
    if (/500/.test(m)) return MENSAGENS_CAMPO.notas;
    if (/200/.test(m)) return MENSAGENS_CAMPO.motivo;
    if (/hora|hh:mm/.test(m)) return MENSAGENS_CAMPO.hora;
    if (/ordem|depois|apos|maior/.test(m)) return c.includes('inicio') || c.includes('fim') ? MENSAGENS_CAMPO.ordem : MENSAGENS_CAMPO.data_ordem;
    return MENSAGENS_CAMPO.invalido;
}
export function errosCampoNormalizados(erros) {
    const saida = {};
    if (!erros || typeof erros !== 'object') return saida;
    for (const [campo, motivo] of Object.entries(erros)) {
        const valor = typeof motivo === 'string' ? motivo : (motivo?.mensagem ?? motivo?.message ?? '');
        saida[campo] = mensagemCampo(campo, valor);
    }
    return saida;
}

// ---------- formatadores (DD-09: sem fuso do navegador) ----------

const NAO_INFORMADO = 'Não informado';

function textoConhecido(mapa, valor) {
    const chave = typeof valor === 'string' ? valor.trim().toLowerCase() : valor;
    if (chave !== null && chave !== undefined && Object.prototype.hasOwnProperty.call(mapa, chave)) return mapa[chave];
    return 'Outro';
}

export function normalizarTimeZone(timeZone) {
    const tz = typeof timeZone === 'string' && timeZone.trim() ? timeZone.trim() : FUSO_PADRAO;
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
        return tz;
    } catch {
        return FUSO_PADRAO;
    }
}

function partesNoFuso(instante, timeZone) {
    const d = instante instanceof Date ? instante : new Date(instante);
    if (Number.isNaN(d.getTime())) return null;
    const tz = normalizarTimeZone(timeZone);
    try {
        const dtf = new Intl.DateTimeFormat('en-US', {
            timeZone: tz,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hourCycle: 'h23',
        });
        const mapa = {};
        for (const p of dtf.formatToParts(d)) if (p.type !== 'literal') mapa[p.type] = Number(p.value);
        return { ano: mapa.year, mes: mapa.month, dia: mapa.day, hora: mapa.hour, minuto: mapa.minute, segundo: mapa.second };
    } catch {
        return null;
    }
}

/** Minutos de deslocamento do fuso no instante (ex.: -180 em America/Sao_Paulo). */
export function fusoOffsetMinutos(instante, timeZone) {
    const d = instante instanceof Date ? instante : new Date(instante);
    if (Number.isNaN(d.getTime())) return null;
    const p = partesNoFuso(d, timeZone);
    if (!p) return null;
    const localComoUtc = Date.UTC(p.ano, p.mes - 1, p.dia, p.hora, p.minuto, p.segundo);
    const utcSegundos = Math.floor(d.getTime() / 1000) * 1000;
    return Math.round((localComoUtc - utcSegundos) / 60000);
}

/** `UTC−03:00` (sinal menos tipográfico) para o instante/fuso. */
export function fusoOffsetTexto(instante, timeZone) {
    const min = fusoOffsetMinutos(instante, timeZone);
    if (min === null) return 'UTC−03:00';
    const sinal = min < 0 ? '−' : '+';
    const abs = Math.abs(min);
    const hh = String(Math.floor(abs / 60)).padStart(2, '0');
    const mm = String(abs % 60).padStart(2, '0');
    return `UTC${sinal}${hh}:${mm}`;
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

/** Instante ISO → `dd/mm/aaaa hh:mm` no fuso do servidor + `(UTC−hh:mm)`. */
export function formatarInstante(valor, timeZone = FUSO_PADRAO) {
    if (valor === null || valor === undefined || valor === '') return NAO_INFORMADO;
    const d = new Date(String(valor));
    if (Number.isNaN(d.getTime())) return NAO_INFORMADO;
    const tz = normalizarTimeZone(timeZone);
    const p = partesNoFuso(d, tz);
    if (!p) return NAO_INFORMADO;
    const dd = String(p.dia).padStart(2, '0');
    const mm = String(p.mes).padStart(2, '0');
    const hh = String(p.hora).padStart(2, '0');
    const mi = String(p.minuto).padStart(2, '0');
    return `${dd}/${mm}/${p.ano} ${hh}:${mi} (${fusoOffsetTexto(d, tz)})`;
}
/** Instante ISO → `dd/mm/aaaa hh:mm` sem sufixo (uso interno em textos com fuso único). */
export function formatarInstanteCurto(valor, timeZone = FUSO_PADRAO) {
    if (valor === null || valor === undefined || valor === '') return NAO_INFORMADO;
    const d = new Date(String(valor));
    if (Number.isNaN(d.getTime())) return NAO_INFORMADO;
    const tz = normalizarTimeZone(timeZone);
    const p = partesNoFuso(d, tz);
    if (!p) return NAO_INFORMADO;
    const dd = String(p.dia).padStart(2, '0');
    const mm = String(p.mes).padStart(2, '0');
    const hh = String(p.hora).padStart(2, '0');
    const mi = String(p.minuto).padStart(2, '0');
    return `${dd}/${mm}/${p.ano} ${hh}:${mi}`;
}
export function formatarHoraNoFuso(valor, timeZone = FUSO_PADRAO) {
    const d = new Date(String(valor ?? ''));
    if (Number.isNaN(d.getTime())) return NAO_INFORMADO;
    const p = partesNoFuso(d, timeZone);
    if (!p) return NAO_INFORMADO;
    return `${String(p.hora).padStart(2, '0')}:${String(p.minuto).padStart(2, '0')}`;
}
/** `YYYY-MM-DD` do calendário no fuso do servidor para um instante ISO. */
export function dataNoFuso(valor, timeZone = FUSO_PADRAO) {
    const d = new Date(String(valor ?? ''));
    if (Number.isNaN(d.getTime())) return null;
    const p = partesNoFuso(d, timeZone);
    if (!p) return null;
    return `${p.ano}-${String(p.mes).padStart(2, '0')}-${String(p.dia).padStart(2, '0')}`;
}

/** Segundos → duração por truncamento (DD-03/§1.3). */
export function formatarDuracaoSegundos(segundos) {
    if (segundos === null || segundos === undefined || segundos === '') return NAO_INFORMADO;
    const n = Number(segundos);
    if (!Number.isFinite(n) || n < 0) return NAO_INFORMADO;
    if (n === 0) return '0 min';
    if (n < 60) return 'menos de 1 min';
    const totalMin = Math.floor(n / 60);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h > 0 && m > 0) return `${h}h ${m}min`;
    if (h > 0) return `${h}h`;
    return `${m} min`;
}
export const formatarDuracao = formatarDuracaoSegundos;
/** Diferença em segundos entre dois instantes do servidor (só formatação). */
export function duracaoEntreInstantes(inicio, fim) {
    const a = new Date(String(inicio ?? ''));
    const b = new Date(String(fim ?? ''));
    if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
    const s = Math.floor((b.getTime() - a.getTime()) / 1000);
    return s >= 0 ? s : null;
}

/** Faixa `{ inicio, fim }`, `{ from, to }` ou (inicio, fim) → `08:00–17:00`. */
export function formatarFaixaHorario(inicio, fim) {
    if (inicio && typeof inicio === 'object') {
        fim = inicio.fim ?? inicio.fim_em ?? inicio.to ?? inicio.end ?? fim;
        inicio = inicio.inicio ?? inicio.inicio_em ?? inicio.from ?? inicio.start;
    }
    const a = formatarHora(inicio);
    const b = formatarHora(fim);
    if (a === NAO_INFORMADO || b === NAO_INFORMADO) return NAO_INFORMADO;
    return `${a}–${b}`;
}

/** Valor de um dia da semana (WeekdayHours) → faixa/Folga/—. */
export function formatarValorDia(dia) {
    if (!dia || typeof dia !== 'object') return DIA_SEM_DEFINICAO;
    if (dia.available === false) return DIA_FOLGA;
    if (dia.available === true) {
        const a = formatarHora(dia.from);
        const b = formatarHora(dia.to);
        if (a === NAO_INFORMADO || b === NAO_INFORMADO) return DIA_SEM_DEFINICAO;
        return `${a}–${b}`;
    }
    return DIA_SEM_DEFINICAO;
}
export function rotuloLeitorDia(dia) {
    const valor = formatarValorDia(dia);
    return valor === DIA_SEM_DEFINICAO ? ROTULO_LEITOR_SEM_HORARIO : valor;
}

// ---------- calendário/semana no fuso da organização ----------

function partesData(data) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(data ?? '').trim());
    if (!m) return null;
    return { ano: Number(m[1]), mes: Number(m[2]), dia: Number(m[3]) };
}
export function somarDiasData(data, dias) {
    const p = partesData(data);
    if (!p) return null;
    const d = new Date(Date.UTC(p.ano, p.mes - 1, p.dia + dias));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
export function diaSemanaDeData(data) {
    const p = partesData(data);
    if (!p) return null;
    const d = new Date(Date.UTC(p.ano, p.mes - 1, p.dia));
    return (d.getUTCDay() + 6) % 7; // 0 = segunda … 6 = domingo
}
export function hojeNoFuso(timeZone = FUSO_PADRAO, agora = new Date()) {
    const p = partesNoFuso(agora, timeZone);
    if (!p) return null;
    return `${p.ano}-${String(p.mes).padStart(2, '0')}-${String(p.dia).padStart(2, '0')}`;
}
export function semanaDeData(data) {
    const p = partesData(data);
    if (!p) return null;
    const wd = diaSemanaDeData(data);
    const inicio = somarDiasData(data, -wd);
    const fim = somarDiasData(inicio, 6);
    const dias = [];
    for (let i = 0; i < 7; i += 1) {
        const chave = somarDiasData(inicio, i);
        const pp = partesData(chave);
        dias.push({
            data: chave,
            indice: i,
            curto: DIAS_SEMANA_CURTO[i],
            longo: DIAS_SEMANA_LONGO[i],
            numero: pp.dia,
            rotuloCurto: `${DIAS_SEMANA_CURTO[i]} ${pp.dia}`,
            rotuloLongo: `${DIAS_SEMANA_LONGO[i]}, ${pp.dia} de ${MESES_PT[pp.mes - 1]}`,
        });
    }
    return { inicio, fim, dias, rotulo: `Semana de ${formatarData(inicio)} a ${formatarData(fim)}` };
}
/** `datetime-local` (YYYY-MM-DDTHH:MM) interpretado no fuso da org → ISO UTC. */
export function localParaUtcIso(valorLocal, timeZone = FUSO_PADRAO) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(valorLocal ?? '').trim());
    if (!m) return null;
    const [, a, mes, d, hh, mi, ss] = m;
    const tentativo = Date.UTC(Number(a), Number(mes) - 1, Number(d), Number(hh), Number(mi), Number(ss ?? 0));
    const tz = normalizarTimeZone(timeZone);
    const off1 = fusoOffsetMinutos(new Date(tentativo), tz);
    if (off1 === null) return null;
    let utc = tentativo - off1 * 60000;
    const off2 = fusoOffsetMinutos(new Date(utc), tz);
    if (off2 !== null && off2 !== off1) utc = tentativo - off2 * 60000;
    const dt = new Date(utc);
    if (Number.isNaN(dt.getTime())) return null;
    return dt.toISOString();
}
/** Instante ISO UTC → valor de input `datetime-local` no fuso da org. */
export function utcIsoParaLocalInput(valor, timeZone = FUSO_PADRAO) {
    const d = new Date(String(valor ?? ''));
    if (Number.isNaN(d.getTime())) return '';
    const p = partesNoFuso(d, timeZone);
    if (!p) return '';
    return `${p.ano}-${String(p.mes).padStart(2, '0')}-${String(p.dia).padStart(2, '0')}T${String(p.hora).padStart(2, '0')}:${String(p.minuto).padStart(2, '0')}`;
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

export function erroNormalizadoP4204(erro) {
    if (erro instanceof ErroP4204) {
        return {
            status: erro.status,
            codigo: erro.codigo,
            mensagem: erro.message,
            erros: erro.erros,
            retryAfterSec: erro.retryAfterSec,
        };
    }
    return {
        status: Number(erro?.status) || 0,
        codigo: erro?.codigo ?? erro?.code ?? null,
        mensagem: typeof erro?.message === 'string' ? erro.message : ERRO_SALVAR,
        erros: erro?.erros && typeof erro.erros === 'object' ? erro.erros : null,
        retryAfterSec: erro?.retryAfterSec ?? null,
    };
}

/** Só aceita caminho sob `/api/v1/expedicao/turnos` (allowlist fechada §5.1). */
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
    const aleatorio = Math.random().toString(36).slice(2, 12);
    return `p4204-${Date.now().toString(36)}-${aleatorio}`;
}
export const chaveIdempotenciaValida = (chave) => /^[A-Za-z0-9._:-]{8,200}$/.test(String(chave ?? ''));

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
 * credentials same-origin, no-store, CSRF em mutações, `Idempotency-Key`
 * obrigatória (gera quando ausente), corpo JSON quando há body. Erros viram
 * `ErroP4204` com o literal PT-BR do adendo §1.7/§1.8.
 */
export async function requisitarP4204(caminho, { method = 'GET', query = null, body = null, ctx = null, idempotencyKey = null, contexto = 'acao', recurso = 'turno', retryKey = null } = {}) {
    const metodo = String(method || 'GET').toUpperCase();
    const base = caminhoTurnosP4204(caminho);
    if (!base) throw new ErroP4204(400, 'invalid_request', ERRO_ACAO_RECARREGAR);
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
        headers['Idempotency-Key'] = idempotencyKey || retryKey || gerarIdempotencyKeyP4204();
    }
    let resposta;
    try {
        resposta = await fetch(url, opcoes);
    } catch {
        throw new ErroP4204(0, 'indisponivel', mensagemErro(0, { contexto: mutacao ? 'acao' : 'leitura', recurso }));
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
        const erros = erro.erros && typeof erro.erros === 'object' ? erro.erros : null;
        const retryAfterSec = lerRetryAfter(resposta);
        const mensagem = mensagemErro(resposta.status, {
            contexto: codigo === 'modulo_desativado' ? 'leitura' : contexto,
            codigo,
            recurso,
            retryAfterSec,
            erros,
        });
        throw new ErroP4204(resposta.status, codigo, mensagem, erros, retryAfterSec);
    }
    const envelope = corpo && typeof corpo === 'object' ? corpo : {};
    return {
        data: envelope.data ?? null,
        meta: envelope.meta ?? null,
        status: resposta.status,
        replayed: resposta.headers?.get?.('idempotency-replayed') === 'true',
    };
}

const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
function idCaminhoP4204(id, recurso = 'turno') {
    const s = String(id ?? '');
    if (!UUID_RE.test(s)) throw new ErroP4204(404, 'nao_encontrado', mensagemErro(404, { recurso }));
    return s;
}

async function listarPaginadoP4204(caminho, query, ctx, { recurso = 'turno', limite = 200, maxPaginas = 50 } = {}) {
    let itens = [];
    let cursor = null;
    let meta = null;
    let paginas = 0;
    do {
        const res = await requisitarP4204(caminho, {
            method: 'GET',
            query: { ...query, limite, cursor },
            ctx,
            contexto: 'leitura',
            recurso,
        });
        if (res.meta) meta = res.meta;
        itens = itens.concat(Array.isArray(res.data) ? res.data : []);
        cursor = res.meta && res.meta.tem_mais ? res.meta.cursor : null;
        paginas += 1;
    } while (cursor && paginas < maxPaginas);
    return { itens, meta };
}

export async function carregarContextoP4204() {
    const resposta = await fetch(CONSOLE_CONTEXT_URL, {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
    });
    if (!resposta.ok) throw new ErroP4204(resposta.status, null, resposta.status === 401 ? ERRO_SESSAO : ERRO_SALVAR);
    const corpo = await resposta.json().catch(() => null);
    return corpo?.data ?? corpo ?? null;
}

export async function listarMotoristasP4204() {
    const resposta = await fetch(`${DRIVERS_URL}?limit=100`, {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
    });
    if (!resposta.ok) {
        let codigo = null;
        try {
            codigo = (await resposta.json())?.codigo ?? null;
        } catch {
            codigo = null;
        }
        throw new ErroP4204(resposta.status, codigo, mensagemErro(resposta.status, { contexto: 'leitura', codigo, recurso: 'motorista' }));
    }
    const corpo = await resposta.json().catch(() => null);
    const lista = Array.isArray(corpo?.data) ? corpo.data : Array.isArray(corpo) ? corpo : [];
    return lista
        .filter((item) => item && typeof item === 'object' && item.id)
        .map((item) => ({ id: item.id, nome: typeof item.nome === 'string' && item.nome.trim() ? item.nome.trim() : 'Motorista' }));
}

export function listarTurnosP4204({ motorista, de, ate }, ctx) {
    return listarPaginadoP4204('/api/v1/expedicao/turnos', { motorista, de, ate }, ctx, { recurso: 'motorista' });
}
export function criarTurnoP4204(payload, ctx, idempotencyKey = null) {
    return requisitarP4204('/api/v1/expedicao/turnos', { method: 'POST', body: payload, ctx, idempotencyKey, contexto: 'acao', recurso: 'turno' }).then((r) => r.data);
}
export function editarTurnoP4204(id, payload, ctx, idempotencyKey = null) {
    return requisitarP4204(`/api/v1/expedicao/turnos/${idCaminhoP4204(id, 'turno')}`, {
        method: 'PATCH',
        body: payload,
        ctx,
        idempotencyKey,
        contexto: 'acao',
        recurso: 'turno',
    }).then((r) => r.data);
}
export function publicarTurnoP4204(id, ctx, idempotencyKey = null) {
    return requisitarP4204(`/api/v1/expedicao/turnos/${idCaminhoP4204(id, 'turno')}/publicar`, {
        method: 'POST',
        body: {},
        ctx,
        idempotencyKey,
        contexto: 'acao',
        recurso: 'turno',
    }).then((r) => r.data);
}
export function cancelarTurnoP4204(id, { motivo } = {}, ctx, idempotencyKey = null) {
    const corpo = {};
    const texto = typeof motivo === 'string' ? motivo.trim() : '';
    if (texto) corpo.motivo = texto;
    return requisitarP4204(`/api/v1/expedicao/turnos/${idCaminhoP4204(id, 'turno')}/cancelar`, {
        method: 'POST',
        body: corpo,
        ctx,
        idempotencyKey,
        contexto: 'acao',
        recurso: 'turno',
    }).then((r) => r.data);
}
export async function carregarHorasP4204({ motorista }, ctx) {
    const res = await requisitarP4204('/api/v1/expedicao/turnos/horas', {
        method: 'GET',
        query: { motorista },
        ctx,
        contexto: 'leitura',
        recurso: 'motorista',
    });
    return { itens: Array.isArray(res.data) ? res.data : [], meta: res.meta };
}
export function listarJornadasP4204({ motorista }, ctx) {
    return listarPaginadoP4204('/api/v1/expedicao/turnos/jornadas', { motorista }, ctx, { recurso: 'motorista' });
}
export function iniciarJornadaP4204({ motorista_id }, ctx, idempotencyKey = null) {
    return requisitarP4204('/api/v1/expedicao/turnos/jornadas', {
        method: 'POST',
        body: { motorista_id },
        ctx,
        idempotencyKey,
        contexto: 'acao',
        recurso: 'motorista',
    }).then((r) => r.data);
}
export function encerrarJornadaP4204(id, fimEm, ctx, idempotencyKey = null) {
    return requisitarP4204(`/api/v1/expedicao/turnos/jornadas/${idCaminhoP4204(id, 'jornada')}`, {
        method: 'PATCH',
        body: { fim_em: fimEm },
        ctx,
        idempotencyKey,
        contexto: 'acao',
        recurso: 'jornada',
    }).then((r) => r.data);
}
export function listarIntervalosP4204({ motorista }, ctx) {
    return listarPaginadoP4204('/api/v1/expedicao/turnos/intervalos', { motorista }, ctx, { recurso: 'motorista' });
}
export function iniciarIntervaloP4204({ motorista_id, duracao_prevista_min = null }, ctx, idempotencyKey = null) {
    const corpo = { motorista_id };
    if (duracao_prevista_min !== null && duracao_prevista_min !== undefined && duracao_prevista_min !== '') {
        corpo.duracao_prevista_min = Number(duracao_prevista_min);
    }
    return requisitarP4204('/api/v1/expedicao/turnos/intervalos', {
        method: 'POST',
        body: corpo,
        ctx,
        idempotencyKey,
        contexto: 'acao',
        recurso: 'motorista',
    }).then((r) => r.data);
}
export function encerrarIntervaloP4204(id, fimEm, ctx, idempotencyKey = null) {
    return requisitarP4204(`/api/v1/expedicao/turnos/intervalos/${idCaminhoP4204(id, 'intervalo')}`, {
        method: 'PATCH',
        body: { fim_em: fimEm },
        ctx,
        idempotencyKey,
        contexto: 'acao',
        recurso: 'intervalo',
    }).then((r) => r.data);
}
export function cancelarIntervaloP4204(id, ctx, idempotencyKey = null) {
    return requisitarP4204(`/api/v1/expedicao/turnos/intervalos/${idCaminhoP4204(id, 'intervalo')}`, {
        method: 'DELETE',
        ctx,
        idempotencyKey,
        contexto: 'acao',
        recurso: 'intervalo',
    }).then((r) => r.data);
}
export async function listarDisponibilidadeP4204({ motorista }, ctx) {
    const res = await requisitarP4204('/api/v1/expedicao/turnos/disponibilidade', {
        method: 'GET',
        query: { motorista },
        ctx,
        contexto: 'leitura',
        recurso: 'motorista',
    });
    return { itens: Array.isArray(res.data) ? res.data : [], meta: res.meta };
}
export function salvarDisponibilidadeP4204(motorista, semanal, ctx, idempotencyKey = null) {
    return requisitarP4204(`/api/v1/expedicao/turnos/disponibilidade/${idCaminhoP4204(motorista, 'motorista')}`, {
        method: 'PUT',
        body: { semanal },
        ctx,
        idempotencyKey,
        contexto: 'acao',
        recurso: 'motorista',
    }).then((r) => r.data);
}
export function aprovarHorariosP4204(motorista, ctx, idempotencyKey = null) {
    return requisitarP4204(`/api/v1/expedicao/turnos/disponibilidade/${idCaminhoP4204(motorista, 'motorista')}/aprovar`, {
        method: 'POST',
        body: {},
        ctx,
        idempotencyKey,
        contexto: 'escala',
        recurso: 'pedido',
    }).then((r) => r.data);
}
export function recusarHorariosP4204(motorista, { motivo } = {}, ctx, idempotencyKey = null) {
    const corpo = {};
    const texto = typeof motivo === 'string' ? motivo.trim() : '';
    if (texto) corpo.motivo = texto;
    return requisitarP4204(`/api/v1/expedicao/turnos/disponibilidade/${idCaminhoP4204(motorista, 'motorista')}/recusar`, {
        method: 'POST',
        body: corpo,
        ctx,
        idempotencyKey,
        contexto: 'escala',
        recurso: 'pedido',
    }).then((r) => r.data);
}
export function listarAusenciasP4204({ motorista }, ctx) {
    return listarPaginadoP4204('/api/v1/expedicao/turnos/ausencias', { motorista }, ctx, { recurso: 'motorista' });
}
export function criarAusenciaP4204({ motorista_id, de, ate, motivo }, ctx, idempotencyKey = null) {
    const corpo = { motorista_id, de, ate };
    const texto = typeof motivo === 'string' ? motivo.trim() : '';
    if (texto) corpo.motivo = texto;
    return requisitarP4204('/api/v1/expedicao/turnos/ausencias', {
        method: 'POST',
        body: corpo,
        ctx,
        idempotencyKey,
        contexto: 'acao',
        recurso: 'motorista',
    }).then((r) => r.data);
}
export function aprovarAusenciaP4204(id, ctx, idempotencyKey = null) {
    return requisitarP4204(`/api/v1/expedicao/turnos/ausencias/${idCaminhoP4204(id, 'afastamento')}/aprovar`, {
        method: 'POST',
        body: {},
        ctx,
        idempotencyKey,
        contexto: 'escala',
        recurso: 'afastamento',
    }).then((r) => r.data);
}
export function recusarAusenciaP4204(id, { motivo } = {}, ctx, idempotencyKey = null) {
    const corpo = {};
    const texto = typeof motivo === 'string' ? motivo.trim() : '';
    if (texto) corpo.motivo = texto;
    return requisitarP4204(`/api/v1/expedicao/turnos/ausencias/${idCaminhoP4204(id, 'afastamento')}/recusar`, {
        method: 'POST',
        body: corpo,
        ctx,
        idempotencyKey,
        contexto: 'escala',
        recurso: 'afastamento',
    }).then((r) => r.data);
}
export function cancelarAusenciaP4204(id, ctx, idempotencyKey = null) {
    return requisitarP4204(`/api/v1/expedicao/turnos/ausencias/${idCaminhoP4204(id, 'afastamento')}`, {
        method: 'DELETE',
        ctx,
        idempotencyKey,
        contexto: 'escala',
        recurso: 'afastamento',
    }).then((r) => r.data);
}
export async function listarAuditoriaP4204({ limite = LIMITE_AUDITORIA_PADRAO, cursor = null } = {}, ctx) {
    const res = await requisitarP4204('/api/v1/expedicao/turnos/auditoria', {
        method: 'GET',
        query: { limite, cursor },
        ctx,
        contexto: 'leitura',
        recurso: 'turno',
    });
    return { itens: Array.isArray(res.data) ? res.data : [], meta: res.meta };
}

// ---------- termos proibidos em texto visível (§1.9) ----------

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
    'View Details',
    'Pausa',
    'em_andamento',
    'on_shift',
    'upcoming',
    'in_progress',
    'driving_week',
    'us_fmcsa',
    'sem_regra',
    'modulo_desativado',
    'forbidden_role',
    'idempotency_conflito',
    'turno.criado',
    'P4.2-',
    'L10',
    'p4204-v1',
    'Idempotency-Key',
    'snake_case',
    'agendado',
    'cancelado',
    'pendente',
    'aprovado',
    'recusado',
    'aberto',
    'encerrado',
    'console',
    'motorista',
    'sistema',
    'usuario',
    'app',
];
// Palavras PT-BR aprovadas pelo adendo só são acusadas como slug quando
// aparecem isoladas ou em contexto de código (aspas/chaves/`=`/`:`).
const TERMOS_AMBIGUOS_PT = new Set(['agendado', 'cancelado', 'pendente', 'aprovado', 'recusado', 'aberto', 'encerrado', 'console', 'motorista', 'sistema', 'usuario', 'app']);
export function encontrarTextosProibidos(texto) {
    const s = String(texto ?? '');
    return TEXTOS_PROIBIDOS.filter((termo) => {
        const escapado = termo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (TERMOS_AMBIGUOS_PT.has(termo)) {
            const isolado = s.trim() === termo;
            if (isolado) return true;
            return new RegExp(`["'\`\\[{(:=]\\s*${escapado}(?![A-Za-zÀ-ÿ0-9_])`).test(s);
        }
        const fronteira = /[A-Za-zÀ-ÿ0-9_]$/.test(termo) ? '(?![A-Za-zÀ-ÿ0-9_])' : '(?![A-Za-zÀ-ÿ0-9_])';
        return new RegExp(`(?<![A-Za-zÀ-ÿ0-9_])${escapado}${fronteira}`).test(s);
    });
}

export const DICIONARIO_P4204 = {
    titulo: TITULO_TELA,
    subtitulo: SUBTITULO_TELA,
    secoes: {
        turnos: TITULO_SECAO_TURNOS,
        horas: TITULO_ABA_HORAS,
        intervalos: TITULO_SECAO_INTERVALOS,
        escala: TITULO_SECAO_ESCALA,
        alteracoes: TITULO_SECAO_ALTERACOES,
    },
    statusTurno: STATUS_TURNO,
    statusIntervalo: STATUS_INTERVALO,
    origem: ORIGEM,
    origemIntervalo: ORIGEM,
    regrasJornada: REGRAS_JORNADA,
    situacaoJornada: SITUACAO_JORNADA,
    blocosHoras: BLOCOS_HORAS,
    segmentoJornada: SEGMENTO_JORNADA,
    diasLongo: DIAS_SEMANA_LONGO,
    diasCurto: DIAS_SEMANA_CURTO,
    statusPedido: STATUS_PEDIDO,
    statusAfastamento: STATUS_AFASTAMENTO,
    recorrencia: RECORRENCIA,
    statusEscala: STATUS_ESCALA,
    acoesAuditoria: ACOES_AUDITORIA,
    atoresAuditoria: ATORES_AUDITORIA,
    recursosAuditoria: RECURSOS_AUDITORIA,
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
