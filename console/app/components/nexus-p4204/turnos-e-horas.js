/* Modificado/adicionado pela Expedição Nexus em 2027-01-01 (P4.2-04 UI — Turnos e horas). */
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { action } from '@ember/object';
import { inject as service } from '@ember/service';
import { next } from '@ember/runloop';
import {
    ACOES_DIALOGO,
    ACOES_ESCALA,
    ACOES_INTERVALO,
    ACOES_JORNADA,
    ACOES_TURNO,
    AJUDA_CANCELAR_INTERVALO,
    AJUDA_ENCERRAR_INTERVALO,
    AJUDA_INICIAR_INTERVALO,
    ATUALIZAR,
    AVISO_EDITAR_HORARIOS,
    AVISO_PUBLICAR_TURNO,
    AVISO_SOMENTE_LEITURA,
    AVISO_SUBSTITUIR_ESCALA,
    CARREGANDO,
    CONFIRMACOES,
    DIA_SEM_DEFINICAO,
    DIAS_SEMANA_LONGO,
    ERROS_CARGA,
    ERRO_422_GERAL,
    ERRO_LEITURA_403,
    ERRO_SALVAR,
    FUSO_PADRAO,
    LIMITE_AUDITORIA_MAX,
    LIMITE_AUDITORIA_MIN,
    LIMITE_AUDITORIA_PADRAO,
    MENSAGENS_CAMPO,
    OPCOES_DIA,
    RECARREGAR,
    ROTULO_LEITOR_SEM_DURACAO,
    ROTULO_LEITOR_SEM_HORARIO,
    S12_DESCRICAO,
    S12_TITULO,
    SEM_REGRA_JORNADA,
    SUBTITULO_SECAO_ESCALA,
    SUBTITULO_SECAO_HORAS,
    SUBTITULO_SECAO_INTERVALOS,
    SUBTITULO_TELA,
    SUCESSOS,
    TENTAR_NOVAMENTE,
    TEXTO_AUDITORIA_SOMENTE_LEITURA,
    TEXTO_FUSO_FORMULARIO,
    TEXTO_PEDIDO_HORARIOS,
    TEXTO_PEDIDO_RECUSADO,
    TEXTO_RESUMO_NOTA,
    TITULO_ABA_HORAS,
    TITULO_AFASTAMENTOS,
    TITULO_DISPO,
    TITULO_JORNADA,
    TITULO_JORNADAS,
    TITULO_JORNADAS_PERIODO,
    TITULO_PAINEL_TURNOS,
    TITULO_RESUMO,
    TITULO_SECAO_ALTERACOES,
    TITULO_SECAO_ESCALA,
    TITULO_SECAO_HORAS,
    TITULO_SECAO_INTERVALOS,
    TITULO_SECAO_TURNOS,
    TITULO_SITUACAO,
    TITULO_TELA,
    TITULO_TURNOS_PERIODO,
    VAZIOS,
    carregarContextoP4204,
    carregarHorasP4204,
    listarAusenciasP4204,
    listarAuditoriaP4204,
    listarDisponibilidadeP4204,
    listarIntervalosP4204,
    listarJornadasP4204,
    listarMotoristasP4204,
    listarTurnosP4204,
    criarAusenciaP4204,
    criarTurnoP4204,
    cancelarAusenciaP4204,
    cancelarIntervaloP4204,
    cancelarTurnoP4204,
    aprovarAusenciaP4204,
    aprovarHorariosP4204,
    dataNoFuso,
    duracaoEntreInstantes,
    editarTurnoP4204,
    encerrarIntervaloP4204,
    encerrarJornadaP4204,
    errosCampoNormalizados,
    erroNormalizadoP4204,
    formatarData,
    formatarDuracaoSegundos,
    formatarHoraNoFuso,
    formatarInstante,
    formatarValorDia,
    gerarIdempotencyKeyP4204,
    hojeNoFuso,
    iniciarIntervaloP4204,
    iniciarJornadaP4204,
    localParaUtcIso,
    mensagemErroCargaP4204,
    normalizarTimeZone,
    publicarTurnoP4204,
    recusarAusenciaP4204,
    recusarHorariosP4204,
    rotuloAcaoAuditoria,
    rotuloAtorAuditoria,
    rotuloOrigem,
    rotuloPublicacao,
    rotuloRecursoAuditoria,
    rotuloSituacaoJornada,
    rotuloStatusAfastamento,
    rotuloStatusIntervalo,
    rotuloStatusPedido,
    rotuloStatusTurno,
    salvarDisponibilidadeP4204,
    semanaDeData,
    somarDiasData,
    turnoPublicado,
    utcIsoParaLocalInput,
} from '../../utils/nexus-p42-04';

const ICONES_STATUS = {
    agendado: 'clock',
    em_andamento: 'play',
    concluido: 'circle-check',
    cancelado: 'circle-xmark',
};
const ICONES_PUBLICACAO = { publicado: 'eye', nao_publicado: 'eye-slash' };
const SECOES = [
    { id: 'turnos', rotulo: TITULO_SECAO_TURNOS },
    { id: 'horas', rotulo: TITULO_ABA_HORAS },
    { id: 'intervalos', rotulo: TITULO_SECAO_INTERVALOS },
    { id: 'escala', rotulo: TITULO_SECAO_ESCALA },
    { id: 'alteracoes', rotulo: TITULO_SECAO_ALTERACOES },
];
const ABAS = SECOES.map((s) => s.id);

function focarElemento(el) {
    if (el && typeof el.focus === 'function') {
        try {
            if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'center', inline: 'nearest' });
        } catch {
            // rolagem pode falhar em ambiente sem layout
        }
        el.focus();
    }
}
function focaveisNoModal(modal) {
    return Array.from(modal.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]')).filter(
        (el) => !el.hidden && el.getClientRects().length > 0
    );
}
function focarInicialNoModal() {
    next(() => {
        if (typeof document === 'undefined') return;
        const modal = document.querySelector('.nexus-p42-04-modal');
        if (!modal) return;
        const preferido = modal.querySelector('[data-foco-inicial]');
        if (preferido && !preferido.disabled) {
            focarElemento(preferido);
            return;
        }
        const focaveis = focaveisNoModal(modal);
        if (focaveis.length) focarElemento(focaveis[0]);
        else focarElemento(modal);
    });
}
function prenderFocoNoModal(event) {
    if (event.key !== 'Tab') return;
    const modal = typeof document !== 'undefined' ? document.querySelector('.nexus-p42-04-modal') : null;
    if (!modal) return;
    const focaveis = focaveisNoModal(modal);
    if (!focaveis.length) {
        event.preventDefault();
        return;
    }
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];
    if (event.shiftKey && document.activeElement === primeiro) {
        event.preventDefault();
        focarElemento(ultimo);
    } else if (!event.shiftKey && document.activeElement === ultimo) {
        event.preventDefault();
        focarElemento(primeiro);
    }
}
function isoAgora() {
    return new Date().toISOString();
}
function extrairMensagemErro(erro) {
    return erroNormalizadoP4204(erro);
}

const UI = {
    titulo: TITULO_TELA,
    subtitulo: SUBTITULO_TELA,
    tituloPainelTurnos: TITULO_PAINEL_TURNOS,
    tituloPainelHoras: TITULO_SECAO_HORAS,
    tituloPainelIntervalos: TITULO_SECAO_INTERVALOS,
    tituloPainelEscala: TITULO_SECAO_ESCALA,
    subtituloHoras: SUBTITULO_SECAO_HORAS,
    subtituloIntervalos: SUBTITULO_SECAO_INTERVALOS,
    subtituloEscala: SUBTITULO_SECAO_ESCALA,
    tituloAlteracoes: TITULO_SECAO_ALTERACOES,
    textoAuditoria: TEXTO_AUDITORIA_SOMENTE_LEITURA,
    avisoSomenteLeitura: AVISO_SOMENTE_LEITURA,
    ajudaIniciarIntervalo: AJUDA_INICIAR_INTERVALO,
    ajudaEncerrarIntervalo: AJUDA_ENCERRAR_INTERVALO,
    ajudaCancelarIntervalo: AJUDA_CANCELAR_INTERVALO,
    textoPedidoHorarios: TEXTO_PEDIDO_HORARIOS,
    textoPedidoRecusado: TEXTO_PEDIDO_RECUSADO,
    avisoEditarHorarios: AVISO_EDITAR_HORARIOS,
    avisoSubstituirEscala: AVISO_SUBSTITUIR_ESCALA,
    avisoPublicarTurno: AVISO_PUBLICAR_TURNO,
    textoResumoNota: TEXTO_RESUMO_NOTA,
    tituloDispo: TITULO_DISPO,
    tituloAfastamentos: TITULO_AFASTAMENTOS,
    tituloJornadas: TITULO_JORNADAS,
    tituloResumo: TITULO_RESUMO,
    tituloSituacao: TITULO_SITUACAO,
    tituloTurnosPeriodo: TITULO_TURNOS_PERIODO,
    tituloJornadasPeriodo: TITULO_JORNADAS_PERIODO,
    tituloJornada: TITULO_JORNADA,
    semRegraJornada: SEM_REGRA_JORNADA,
    s12Titulo: S12_TITULO,
    s12Descricao: S12_DESCRICAO,
    atualizar: ATUALIZAR,
    tentarNovamente: TENTAR_NOVAMENTE,
    recarregar: RECARREGAR,
    acoes: ACOES_TURNO,
    acoesIntervalo: ACOES_INTERVALO,
    acoesJornada: ACOES_JORNADA,
    acoesEscala: ACOES_ESCALA,
    acoesDialogo: ACOES_DIALOGO,
    opcoesDia: OPCOES_DIA,
    diasLongos: DIAS_SEMANA_LONGO,
    diaSemDefinicao: DIA_SEM_DEFINICAO,
    rotuloSemHorario: ROTULO_LEITOR_SEM_HORARIO,
    rotuloSemDuracao: ROTULO_LEITOR_SEM_DURACAO,
    carregando: CARREGANDO,
    vazios: VAZIOS,
    errosCarga: ERROS_CARGA,
    sucessos: SUCESSOS,
    confirmacoes: {
        ...CONFIRMACOES,
        iniciarJornada: 'Iniciar jornada',
        encerrarJornada: 'Encerrar jornada',
        iniciarIntervaloBotao: 'Iniciar intervalo',
        encerrarIntervaloBotao: 'Encerrar intervalo',
        cancelarIntervaloBotao: 'Cancelar intervalo',
        cancelarTurnoBotao: 'Cancelar turno',
        voltar: 'Voltar',
        motivoCancelamento: 'Motivo do cancelamento (opcional)',
        motivoCancelamentoPlaceholder: 'Ex.: Reorganização da rota',
        motivoRecusa: 'Motivo da recusa (opcional)',
        motivoRecusaHorariosPlaceholder: 'Ex.: Horário indisponível para a equipe',
        duracaoPrevista: 'Duração prevista (minutos) (opcional)',
        duracaoPrevistaPlaceholder: 'Ex.: 30',
        turnoNovo: 'Adicionar turno',
        turnoEditar: 'Editar turno',
        cancelarTurno: 'Cancelar turno?',
        obrigatorio: 'Obrigatório',
    },
};

export default class NexusP4204TurnosEHorasComponent extends Component {
    @service('nexus-p4209-flags') flags;

    ui = UI;
    timeZoneDefault = FUSO_PADRAO;

    @tracked ctx = null;
    @tracked papel = 'viewer';
    @tracked timezone = FUSO_PADRAO;
    @tracked estadoInicial = 'carregando'; // carregando | erro | pronto
    @tracked erroInicial = null;
    @tracked desativado = false;
    @tracked secao = 'turnos';

    @tracked motoristas = [];
    @tracked estadoMotoristas = 'ocioso';
    @tracked erroMotoristas = null;
    @tracked motoristaSel = '';

    @tracked dialogHost = null;
    @tracked dialogoTipo = null;
    @tracked dialogoEnviando = false;
    @tracked dialogoErro = null;
    @tracked dialogoErrosCampo = {};
    @tracked dialogoAlvo = null;
    @tracked dialogoMotivo = '';
    @tracked dialogoDuracao = '';
    @tracked formTurno = { titulo: '', inicioLocal: '', fimLocal: '', notas: '', publicar: false };
    @tracked formAfastamento = { de: '', ate: '', motivo: '' };
    @tracked formHorarios = [];

    @tracked turnosCarregando = false;
    @tracked turnosErro = null;
    @tracked turnosItens = [];
    @tracked turnosSucesso = null;
    @tracked turnosAtualizadoEm = null;
    @tracked turnosMenuId = null;

    @tracked horasCarregando = false;
    @tracked horasErro = null;
    @tracked horasItem = null;
    @tracked horasMeta = null;
    @tracked horasAtualizadoEm = null;
    @tracked horasSucesso = null;

    @tracked jornadasCarregando = false;
    @tracked jornadasErro = null;
    @tracked jornadasItens = [];
    @tracked jornadasMeta = null;

    @tracked intervalosCarregando = false;
    @tracked intervalosErro = null;
    @tracked intervalosItens = [];
    @tracked intervalosMeta = null;
    @tracked intervalosAtualizadoEm = null;
    @tracked intervalosSucesso = null;

    @tracked dispoCarregando = false;
    @tracked dispoErro = null;
    @tracked dispo = null;
    @tracked dispoMeta = null;
    @tracked dispoAtualizadoEm = null;
    @tracked dispoSucesso = null;

    @tracked ausenciasCarregando = false;
    @tracked ausenciasErro = null;
    @tracked ausencias = [];
    @tracked ausenciasMeta = null;
    @tracked ausenciasAtualizadoEm = null;
    @tracked afastamentoSucesso = null;

    @tracked auditoriaCarregando = false;
    @tracked auditoriaErro = null;
    @tracked auditoriaItens = [];
    @tracked auditoriaMeta = null;
    @tracked auditoriaLimite = String(LIMITE_AUDITORIA_PADRAO);
    @tracked auditoriaErroLimite = null;
    @tracked auditoriaMaisCarregando = false;
    @tracked auditoriaErroMais = null;
    @tracked auditoriaCarregada = false;

    _carregados = new Set();
    _semanaInicio = null;
    _semanaNavegada = false;
    _dialogHost = null;
    _gatilho = null;
    _menuGatilho = null;
    _tokenTurnos = 0;
    _tokenHoras = 0;
    _tokenJornadas = 0;
    _tokenIntervalos = 0;
    _tokenDispo = 0;
    _tokenAusencias = 0;
    _tokenAuditoria = 0;
    _auditoriaLimiteUsado = LIMITE_AUDITORIA_PADRAO;
    _assinaturaChave = null;
    _chaveAtual = null;
    _reutilizarChave = false;
    _focoHorarioId = null;
    _instanteAcaoDialogo = null;

    constructor() {
        super(...arguments);
        this._iniciar();
    }

    get podeGerir() {
        return this.papel === 'manager' || this.ctx?.capabilities?.manage === true;
    }

    get secoes() {
        return SECOES;
    }

    get secaoRotulo() {
        return SECOES.find((s) => s.id === this.secao)?.rotulo ?? TITULO_SECAO_TURNOS;
    }

    get nomeMotoristaSelecionado() {
        const achado = (this.motoristas ?? []).find((m) => m.id === this.motoristaSel);
        return achado?.nome ?? 'Motorista';
    }

    get appNomeMarca() {
        return '';
    }

    /* -- Ciclo de vida ------------------------------------------------------ */

    async _iniciar() {
        this.estadoInicial = 'carregando';
        this.erroInicial = null;
        this.desativado = false;
        let contexto = null;
        try {
            contexto = await carregarContextoP4204();
        } catch (erro) {
            const e = erroNormalizadoP4204(erro);
            this.estadoInicial = 'erro';
            this.erroInicial = { mensagem: e.status === 401 ? 'Sua sessão expirou. Entre novamente.' : ERRO_SALVAR };
            return;
        }
        this.ctx = contexto;
        this.papel = contexto?.papel ?? 'viewer';
        if (contexto?.timezone) this.timezone = normalizarTimeZone(contexto.timezone);
        try {
            if (this.flags?.garantirCarregamento) await this.flags.garantirCarregamento();
        } catch {
            // default false
        }
        if (!this.flags?.turnosAtivo) {
            this.desativado = true;
            this.estadoInicial = 'pronto';
            return;
        }
        this.estadoInicial = 'pronto';
        this._inicializarSemana();
        await this._carregarMotoristas();
    }

    _inicializarSemana() {
        if (!this._semanaInicio) {
            const hoje = hojeNoFuso(this.timezone);
            const semana = semanaDeData(hoje);
            this._semanaInicio = semana?.inicio ?? null;
        }
    }

    @action
    async recarregarTela() {
        if (this.flags?.recarregar) await this.flags.recarregar().catch(() => null);
        else if (this.flags?.garantirCarregamento) await this.flags.garantirCarregamento().catch(() => null);
        this._resetarTudo();
        await this._iniciar();
    }

    _resetarTudo() {
        this.ctx = null;
        this.papel = 'viewer';
        this.estadoInicial = 'carregando';
        this.erroInicial = null;
        this.desativado = false;
        this.motoristas = [];
        this.estadoMotoristas = 'ocioso';
        this.erroMotoristas = null;
        this.motoristaSel = '';
        this.secao = 'turnos';
        this._carregados = new Set();
        this._semanaInicio = null;
        this._semanaNavegada = false;
        this._resetarPaineis();
        this._fecharDialogoInterno(false);
    }

    @action
    silenciarRascunhoGlobal(event) {
        event.stopPropagation();
    }

    @action
    prepararDialogHost() {
        if (typeof document === 'undefined') return;
        if (!this._dialogHost || !this._dialogHost.isConnected) {
            const host = document.createElement('div');
            host.className = 'nexus-p42-04-dialog-host';
            host.setAttribute('data-test-p4204-dialog-host', '');
            document.body.appendChild(host);
            this._dialogHost = host;
        }
        this.dialogHost = this._dialogHost;
    }

    @action
    limparDialogHost() {
        if (this._dialogHost?.parentNode) this._dialogHost.parentNode.removeChild(this._dialogHost);
        this._dialogHost = null;
        this.dialogHost = null;
    }

    /* -- Motoristas --------------------------------------------------------- */

    async _carregarMotoristas() {
        this.estadoMotoristas = 'carregando';
        this.erroMotoristas = null;
        try {
            const lista = await listarMotoristasP4204();
            this.motoristas = lista;
            this.estadoMotoristas = 'pronto';
            if (this.motoristaSel && !lista.some((m) => m.id === this.motoristaSel)) this.motoristaSel = '';
        } catch (erro) {
            const e = extrairMensagemErro(erro);
            if (e.status === 404 && e.codigo === 'modulo_desativado') {
                this.desativado = true;
                this.estadoInicial = 'pronto';
                return;
            }
            this.estadoMotoristas = 'erro';
            this.erroMotoristas = {
                mensagem: e.status === 403 ? ERRO_LEITURA_403 : e.status === 401 ? 'Sua sessão expirou. Entre novamente.' : 'Não foi possível carregar os motoristas.',
                podeTentar: e.status !== 401 && e.status !== 403,
            };
        }
    }

    @action
    async tentarMotoristas() {
        await this._carregarMotoristas();
    }

    @action
    alterarMotorista(event) {
        const valor = event?.target?.value ?? '';
        if (valor === this.motoristaSel) return;
        this.motoristaSel = valor;
        this._resetarPaineis();
        this._carregados = new Set();
        this._fecharDialogoInterno(false);
        if (!valor) {
            if (this.secao === 'alteracoes') this._carregarSecaoAtual();
            return;
        }
        this._carregarSecaoAtual();
    }

    /* -- Seções ------------------------------------------------------------- */

    @action
    selecionarSecao(secao) {
        if (!ABAS.includes(secao) || secao === this.secao) return;
        this.secao = secao;
        this.turnosMenuId = null;
        this._carregarSecaoAtual();
    }

    @action
    alterarSecaoSelect(event) {
        this.selecionarSecao(event?.target?.value ?? 'turnos');
    }

    @action
    tratarTecladoAbas(event) {
        if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        let i = ABAS.indexOf(this.secao);
        if (event.key === 'ArrowRight') i = (i + 1) % ABAS.length;
        else if (event.key === 'ArrowLeft') i = (i - 1 + ABAS.length) % ABAS.length;
        else if (event.key === 'Home') i = 0;
        else i = ABAS.length - 1;
        const alvo = ABAS[i];
        this.selecionarSecao(alvo);
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            focarElemento(document.getElementById(`nexus-p42-04-aba-${alvo}`));
        });
    }

    _precisaMotorista(secao = this.secao) {
        return secao !== 'alteracoes';
    }

    _carregarSecaoAtual() {
        if (this._precisaMotorista() && !this.motoristaSel) return;
        if (this.secao === 'turnos') this.carregarTurnos();
        else if (this.secao === 'horas') this.carregarHorasCompleto();
        else if (this.secao === 'intervalos') this.carregarIntervalos();
        else if (this.secao === 'escala') this.carregarEscala();
        else if (this.secao === 'alteracoes') this.carregarAuditoria();
    }

    _resetarPaineis() {
        this.turnosCarregando = false;
        this.turnosErro = null;
        this.turnosItens = [];
        this.turnosSucesso = null;
        this.turnosAtualizadoEm = null;
        this.turnosMenuId = null;
        this.horasCarregando = false;
        this.horasErro = null;
        this.horasItem = null;
        this.horasMeta = null;
        this.horasAtualizadoEm = null;
        this.horasSucesso = null;
        this.jornadasCarregando = false;
        this.jornadasErro = null;
        this.jornadasItens = [];
        this.jornadasMeta = null;
        this.intervalosCarregando = false;
        this.intervalosErro = null;
        this.intervalosItens = [];
        this.intervalosMeta = null;
        this.intervalosAtualizadoEm = null;
        this.intervalosSucesso = null;
        this.dispoCarregando = false;
        this.dispoErro = null;
        this.dispo = null;
        this.dispoMeta = null;
        this.dispoAtualizadoEm = null;
        this.dispoSucesso = null;
        this.ausenciasCarregando = false;
        this.ausenciasErro = null;
        this.ausencias = [];
        this.ausenciasMeta = null;
        this.ausenciasAtualizadoEm = null;
        this.afastamentoSucesso = null;
        this.auditoriaCarregando = false;
        this.auditoriaErro = null;
        this.auditoriaItens = [];
        this.auditoriaMeta = null;
        this.auditoriaErroLimite = null;
        this.auditoriaMaisCarregando = false;
        this.auditoriaErroMais = null;
        this.auditoriaCarregada = false;
    }

    _aplicarTimezoneMeta(meta) {
        const tz = meta?.timezone;
        if (typeof tz === 'string' && tz) {
            const normalizada = normalizarTimeZone(tz);
            if (normalizada !== this.timezone) {
                this.timezone = normalizada;
                if (!this._semanaNavegada) {
                    this._semanaInicio = null;
                    this._inicializarSemana();
                }
            }
        }
    }

    _marcarCarregado(secao) {
        this._carregados.add(secao);
    }

    _erroCargaPara(secao, erro, recurso = 'motorista') {
        const e = extrairMensagemErro(erro);
        if (e.status === 404 && e.codigo === 'modulo_desativado') {
            this.desativado = true;
            return { desativado: true };
        }
        const mensagemPadrao = e.status === 403 ? ERRO_LEITURA_403 : e.status === 401 ? 'Sua sessão expirou. Entre novamente.' : mensagemErroCargaP4204(secao, e, { recurso });
        return {
            status: e.status,
            codigo: e.codigo,
            mensagem: mensagemPadrao || mensagemErroCargaP4204(secao, e, { recurso }),
            podeTentar: e.status !== 401 && e.status !== 403,
            recarregar: e.status === 404,
        };
    }

    /* -- Turnos ------------------------------------------------------------- */

    get turnosSemana() {
        if (!this._semanaInicio) return null;
        return semanaDeData(this._semanaInicio);
    }

    get turnosSemanaRotulo() {
        return this.turnosSemana?.rotulo ?? '';
    }

    _acoesDoTurno(turno) {
        if (!turno) return [];
        const status = turno.status;
        const acoes = [];
        if (status === 'agendado' || status === 'em_andamento') acoes.push({ tipo: 'editar', rotulo: ACOES_TURNO.editar });
        if (status === 'agendado' && !turnoPublicado(turno)) acoes.push({ tipo: 'publicar', rotulo: ACOES_TURNO.publicar });
        if (status === 'agendado') acoes.push({ tipo: 'iniciar', rotulo: ACOES_TURNO.iniciar });
        if (status === 'em_andamento') acoes.push({ tipo: 'concluir', rotulo: ACOES_TURNO.concluir });
        if (status === 'agendado' || status === 'em_andamento') acoes.push({ tipo: 'cancelar', rotulo: ACOES_TURNO.cancelar });
        return acoes;
    }

    _comporTurno(item) {
        const status = item?.status ?? null;
        const publicado = turnoPublicado(item);
        const statusRotulo = rotuloStatusTurno(status);
        return {
            id: item?.id,
            original: item,
            faixa: `${formatarHoraNoFuso(item?.inicio_em, this.timezone)}–${formatarHoraNoFuso(item?.fim_em, this.timezone)}`,
            titulo: typeof item?.titulo === 'string' && item.titulo.trim() ? item.titulo.trim() : null,
            statusRotulo,
            statusIcone: ICONES_STATUS[String(status)] ?? 'circle-dot',
            publicacaoRotulo: rotuloPublicacao(item?.publicado_em),
            publicacaoIcone: publicado ? ICONES_PUBLICACAO.publicado : ICONES_PUBLICACAO.nao_publicado,
            motivoCancelamento: status === 'cancelado' && item?.cancelado_motivo ? item.cancelado_motivo : null,
            acoes: this.podeGerir ? this._acoesDoTurno(item) : [],
            temAcoes: this.podeGerir && this._acoesDoTurno(item).length > 0,
        };
    }

    get turnosGrade() {
        const semana = this.turnosSemana;
        if (!semana) return [];
        const hoje = hojeNoFuso(this.timezone);
        return semana.dias.map((dia) => {
            const itens = (this.turnosItens ?? []).filter((t) => dataNoFuso(t?.inicio_em, this.timezone) === dia.data).map((t) => this._comporTurno(t));
            return {
                ...dia,
                ehHoje: dia.data === hoje,
                itens,
                vazio: itens.length === 0,
                ariaDia: dia.rotuloLongo,
            };
        });
    }

    get turnosVazia() {
        return !this.turnosCarregando && !this.turnosErro && (this.turnosItens ?? []).length === 0;
    }

    get turnosAtualizadoTexto() {
        return this.turnosAtualizadoEm ? `Atualizado em ${formatarInstante(this.turnosAtualizadoEm, this.timezone)}` : '';
    }

    @action
    async carregarTurnos(event) {
        event?.preventDefault?.();
        if (!this.motoristaSel) return;
        const token = ++this._tokenTurnos;
        this.turnosCarregando = true;
        this.turnosErro = null;
        this.turnosSucesso = null;
        this.turnosMenuId = null;
        const semana = this.turnosSemana;
        try {
            const res = await listarTurnosP4204({ motorista: this.motoristaSel, de: semana?.inicio, ate: semana?.fim }, this.ctx);
            if (token !== this._tokenTurnos || this.isDestroyed || this.isDestroying) return;
            this._aplicarTimezoneMeta(res.meta);
            this.turnosItens = res.itens ?? [];
            this.turnosAtualizadoEm = isoAgora();
            this._marcarCarregado('turnos');
        } catch (erro) {
            if (token !== this._tokenTurnos || this.isDestroyed || this.isDestroying) return;
            const tratado = this._erroCargaPara('turnos', erro, 'motorista');
            if (tratado.desativado) return;
            this.turnosErro = tratado;
            this.turnosItens = [];
        } finally {
            if (token === this._tokenTurnos) this.turnosCarregando = false;
        }
    }

    @action
    semanaAnterior() {
        if (!this._semanaInicio) this._inicializarSemana();
        this._semanaInicio = somarDiasData(this._semanaInicio, -7);
        this._semanaNavegada = true;
        this.turnosSucesso = null;
        if (this.motoristaSel) this.carregarTurnos();
    }

    @action
    semanaProxima() {
        if (!this._semanaInicio) this._inicializarSemana();
        this._semanaInicio = somarDiasData(this._semanaInicio, 7);
        this._semanaNavegada = true;
        this.turnosSucesso = null;
        if (this.motoristaSel) this.carregarTurnos();
    }

    @action
    irParaHoje() {
        const semana = semanaDeData(hojeNoFuso(this.timezone));
        this._semanaInicio = semana?.inicio ?? this._semanaInicio;
        this._semanaNavegada = false;
        this.turnosSucesso = null;
        if (this.motoristaSel) this.carregarTurnos();
    }

    @action
    alternarMenuTurno(turnoOriginal, event) {
        event?.preventDefault?.();
        event?.stopPropagation?.();
        const id = turnoOriginal?.id;
        if (!id) return;
        if (this.turnosMenuId === id) {
            this.fecharMenuTurno();
            return;
        }
        this.turnosMenuId = id;
        this._menuGatilho = document.getElementById(`nexus-p42-04-acoes-${id}`);
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            const menu = document.getElementById(`nexus-p42-04-menu-${id}`);
            const primeiro = menu?.querySelector('[role="menuitem"]');
            if (primeiro) focarElemento(primeiro);
        });
    }

    @action
    fecharMenuTurno() {
        const id = this.turnosMenuId;
        this.turnosMenuId = null;
        const gatilho = this._menuGatilho || (id ? document.getElementById(`nexus-p42-04-acoes-${id}`) : null);
        this._menuGatilho = null;
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            if (gatilho && gatilho.isConnected) focarElemento(gatilho);
            else {
                const fallback = document.querySelector('[data-test-p4204-acoes-menu]');
                if (fallback) focarElemento(fallback);
            }
        });
    }

    @action
    tecladoMenuTurno(turnoId, event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            this.fecharMenuTurno();
            return;
        }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return;
        const menu = document.getElementById(`nexus-p42-04-menu-${turnoId}`);
        if (!menu) return;
        const itens = Array.from(menu.querySelectorAll('[role="menuitem"]'));
        if (!itens.length) return;
        event.preventDefault();
        const atual = itens.indexOf(document.activeElement);
        let idx = atual;
        if (event.key === 'ArrowDown') idx = atual < 0 ? 0 : (atual + 1) % itens.length;
        else if (event.key === 'ArrowUp') idx = atual <= 0 ? itens.length - 1 : atual - 1;
        else if (event.key === 'Home') idx = 0;
        else idx = itens.length - 1;
        focarElemento(itens[idx]);
    }

    @action
    abrirAcaoTurno(tipo, turnoOriginal, event) {
        if (!this.podeGerir || !turnoOriginal) return;
        const tipoDialogo = String(tipo ?? '').startsWith('turno-') ? tipo : `turno-${tipo}`;
        this._abrirDialogo(tipoDialogo, turnoOriginal, event);
        const id = turnoOriginal.id;
        this.turnosMenuId = null;
        this._gatilho = document.getElementById(`nexus-p42-04-acoes-${id}`) || event?.currentTarget || null;
    }

    @action
    abrirNovoTurno(event) {
        if (!this.podeGerir) return;
        this._gatilho = event?.currentTarget ?? (typeof document !== 'undefined' ? document.activeElement : null);
        this._prepararDialogo('turno-novo');
        this.formTurno = { titulo: '', inicioLocal: '', fimLocal: '', notas: '', publicar: false };
    }

    @action
    abrirEditarTurno(turnoOriginal, event) {
        if (!this.podeGerir || !turnoOriginal) return;
        const gatilhoMenu = turnoOriginal.id ? document.getElementById(`nexus-p42-04-acoes-${turnoOriginal.id}`) : null;
        this._gatilho = gatilhoMenu || event?.currentTarget || (typeof document !== 'undefined' ? document.activeElement : null);
        this._prepararDialogo('turno-editar', turnoOriginal);
        this.dialogoAlvo = turnoOriginal;
        this.formTurno = {
            titulo: turnoOriginal.titulo ?? '',
            inicioLocal: utcIsoParaLocalInput(turnoOriginal.inicio_em, this.timezone),
            fimLocal: utcIsoParaLocalInput(turnoOriginal.fim_em, this.timezone),
            notas: turnoOriginal.notas ?? '',
            publicar: false,
            _originais: {
                titulo: turnoOriginal.titulo ?? '',
                inicioLocal: utcIsoParaLocalInput(turnoOriginal.inicio_em, this.timezone),
                fimLocal: utcIsoParaLocalInput(turnoOriginal.fim_em, this.timezone),
                notas: turnoOriginal.notas ?? '',
            },
        };
        this.turnosMenuId = null;
    }

    @action
    atualizarCampoTurno(campo, event) {
        const valor = campo === 'publicar' ? Boolean(event?.target?.checked) : (event?.target?.value ?? '');
        this.formTurno = { ...this.formTurno, [campo]: valor };
        if (this.dialogoErrosCampo && Object.keys(this.dialogoErrosCampo).length) {
            const mapa = { titulo: 'titulo', inicioLocal: 'inicio_em', fimLocal: 'fim_em', notas: 'notas' };
            const chave = mapa[campo];
            if (chave && this.dialogoErrosCampo[chave]) {
                const copia = { ...this.dialogoErrosCampo };
                delete copia[chave];
                this.dialogoErrosCampo = copia;
            }
        }
        if (this.dialogoErro) this.dialogoErro = null;
    }

    /* -- Horas / Jornadas --------------------------------------------------- */

    get horasSituacaoRotulo() {
        return rotuloSituacaoJornada(this.horasItem?.situacao ?? 'sem_regra');
    }

    get horasSemRegra() {
        return (this.horasItem?.situacao ?? 'sem_regra') === 'sem_regra';
    }

    get jornadaSemAberta() {
        return !this.jornadaAberta?.id;
    }

    get horasPeriodoTexto() {
        const de = this.horasMeta?.de;
        const ate = this.horasMeta?.ate;
        if (!de || !ate) return '';
        return `Período de ${formatarData(de)} a ${formatarData(ate)}`;
    }

    get horasResumo() {
        const item = this.horasItem;
        if (!item) return null;
        return {
            planejado: formatarDuracaoSegundos(item.planejado_s),
            trabalhado: formatarDuracaoSegundos(item.trabalhado_s),
            intervalos: formatarDuracaoSegundos(item.intervalo_s),
        };
    }

    get horasTurnosResumo() {
        const t = this.horasItem?.turnos;
        if (!t || typeof t !== 'object') return null;
        const n = Number(t.total) || 0;
        return {
            total: `${n} ${n === 1 ? 'turno' : 'turnos'}`,
            linha: `Agendados ${Number(t.agendados) || 0} · Em andamento ${Number(t.em_andamento) || 0} · Concluídos ${Number(t.concluidos) || 0} · Cancelados ${Number(t.cancelados) || 0}`,
        };
    }

    get horasJornadasResumo() {
        const j = this.horasItem?.jornadas;
        if (!j || typeof j !== 'object') return null;
        const n = Number(j.quantidade) || 0;
        return {
            total: `${n} ${n === 1 ? 'jornada' : 'jornadas'}`,
            aberta: (Number(j.aberta) || 0) > 0,
        };
    }

    get horasAtualizadoTexto() {
        return this.horasAtualizadoEm ? `Atualizado em ${formatarInstante(this.horasAtualizadoEm, this.timezone)}` : '';
    }

    get jornadaAberta() {
        return (this.jornadasItens ?? []).find((j) => j && j.situacao === 'aberta') ?? null;
    }

    get jornadaEmAndamento() {
        return Boolean(this.horasItem?.em_jornada);
    }

    get jornadaDesdeTexto() {
        const inicio = this.jornadaAberta?.inicio_em;
        return formatarInstante(inicio, this.timezone);
    }

    get jornadasView() {
        return (this.jornadasItens ?? []).map((j) => {
            const aberta = j?.situacao === 'aberta';
            return {
                id: j?.id,
                inicio: formatarInstante(j?.inicio_em, this.timezone),
                fim: aberta ? 'Em andamento' : formatarInstante(j?.fim_em, this.timezone),
                duracao: aberta ? 'Em andamento' : formatarDuracaoSegundos(duracaoEntreInstantes(j?.inicio_em, j?.fim_em)),
                origem: rotuloOrigem(j?.origem),
            };
        });
    }

    get jornadasVazia() {
        return !this.jornadasCarregando && !this.jornadasErro && (this.jornadasItens ?? []).length === 0;
    }

    @action
    async carregarHorasCompleto(event) {
        event?.preventDefault?.();
        if (!this.motoristaSel) return;
        await Promise.all([this._carregarHoras(), this._carregarJornadas()]);
    }

    async _carregarHoras() {
        if (!this.motoristaSel) return;
        const token = ++this._tokenHoras;
        this.horasCarregando = true;
        this.horasErro = null;
        this.horasSucesso = null;
        try {
            const res = await carregarHorasP4204({ motorista: this.motoristaSel }, this.ctx);
            if (token !== this._tokenHoras || this.isDestroyed || this.isDestroying) return;
            this._aplicarTimezoneMeta(res.meta);
            const item = (res.itens ?? []).find((i) => i?.motorista_id === this.motoristaSel) ?? (res.itens ?? [])[0] ?? null;
            this.horasItem = item;
            this.horasMeta = res.meta ?? null;
            this.horasAtualizadoEm = item?.as_of ?? isoAgora();
            this._marcarCarregado('horas');
        } catch (erro) {
            if (token !== this._tokenHoras || this.isDestroyed || this.isDestroying) return;
            const tratado = this._erroCargaPara('horas', erro, 'motorista');
            if (tratado.desativado) return;
            this.horasErro = tratado;
            this.horasItem = null;
        } finally {
            if (token === this._tokenHoras) this.horasCarregando = false;
        }
    }

    async _carregarJornadas() {
        if (!this.motoristaSel) return;
        const token = ++this._tokenJornadas;
        this.jornadasCarregando = true;
        this.jornadasErro = null;
        try {
            const res = await listarJornadasP4204({ motorista: this.motoristaSel }, this.ctx);
            if (token !== this._tokenJornadas || this.isDestroyed || this.isDestroying) return;
            this.jornadasItens = res.itens ?? [];
            this.jornadasMeta = res.meta ?? null;
        } catch (erro) {
            if (token !== this._tokenJornadas || this.isDestroyed || this.isDestroying) return;
            const tratado = this._erroCargaPara('jornadas', erro, 'motorista');
            if (tratado.desativado) return;
            this.jornadasErro = tratado;
            this.jornadasItens = [];
        } finally {
            if (token === this._tokenJornadas) this.jornadasCarregando = false;
        }
    }

    @action
    recarregarJornadas() {
        this._carregarJornadas();
    }

    @action
    abrirAcaoJornada(tipo, event) {
        if (!this.podeGerir) return;
        if (tipo === 'jornada-encerrar' && !this.jornadaAberta?.id) return;
        this._abrirDialogo(tipo, tipo === 'jornada-encerrar' ? this.jornadaAberta : null, event);
    }

    /* -- Intervalos --------------------------------------------------------- */

    get intervaloAberto() {
        return (this.intervalosItens ?? []).find((i) => i && i.situacao === 'aberto') ?? null;
    }

    get intervalosAtualizadoTexto() {
        return this.intervalosAtualizadoEm ? `Atualizado em ${formatarInstante(this.intervalosAtualizadoEm, this.timezone)}` : '';
    }

    get intervaloAbertoDesdeTexto() {
        return `Em intervalo desde ${formatarInstante(this.intervaloAberto?.inicio_em, this.timezone)}`;
    }

    get intervaloDuracaoPrevistaTexto() {
        const n = this.intervaloAberto?.duracao_prevista_min;
        return n === null || n === undefined ? null : `Duração prevista: ${n} min`;
    }

    get intervalosView() {
        return (this.intervalosItens ?? []).map((i) => {
            const aberto = i?.situacao === 'aberto';
            const previsto = i?.duracao_prevista_min;
            return {
                id: i?.id,
                inicio: formatarInstante(i?.inicio_em, this.timezone),
                fim: aberto ? 'Em andamento' : formatarInstante(i?.fim_em, this.timezone),
                duracao: aberto ? 'Em andamento' : formatarDuracaoSegundos(duracaoEntreInstantes(i?.inicio_em, i?.fim_em)),
                previsto: previsto === null || previsto === undefined ? DIA_SEM_DEFINICAO : `${previsto} min`,
                previstoEhVazio: previsto === null || previsto === undefined,
                situacaoRotulo: rotuloStatusIntervalo(i?.situacao),
                origem: rotuloOrigem(i?.origem),
            };
        });
    }

    get intervalosVazio() {
        return !this.intervalosCarregando && !this.intervalosErro && (this.intervalosItens ?? []).length === 0;
    }

    @action
    async carregarIntervalos(event) {
        event?.preventDefault?.();
        if (!this.motoristaSel) return;
        const token = ++this._tokenIntervalos;
        this.intervalosCarregando = true;
        this.intervalosErro = null;
        this.intervalosSucesso = null;
        try {
            const res = await listarIntervalosP4204({ motorista: this.motoristaSel }, this.ctx);
            if (token !== this._tokenIntervalos || this.isDestroyed || this.isDestroying) return;
            this._aplicarTimezoneMeta(res.meta);
            this.intervalosItens = res.itens ?? [];
            this.intervalosMeta = res.meta ?? null;
            this.intervalosAtualizadoEm = isoAgora();
            this._marcarCarregado('intervalos');
        } catch (erro) {
            if (token !== this._tokenIntervalos || this.isDestroyed || this.isDestroying) return;
            const tratado = this._erroCargaPara('intervalos', erro, 'motorista');
            if (tratado.desativado) return;
            this.intervalosErro = tratado;
            this.intervalosItens = [];
        } finally {
            if (token === this._tokenIntervalos) this.intervalosCarregando = false;
        }
    }

    @action
    abrirAcaoIntervalo(tipo, event) {
        if (!this.podeGerir) return;
        if ((tipo === 'intervalo-encerrar' || tipo === 'intervalo-cancelar') && !this.intervaloAberto?.id) return;
        this._abrirDialogo(tipo, this.intervaloAberto, event);
        this.dialogoDuracao = '';
    }

    /* -- Escala (disponibilidade + afastamentos) --------------------------- */

    get dispoAtualizadoTexto() {
        return this.dispoAtualizadoEm ? `Atualizado em ${formatarInstante(this.dispoAtualizadoEm, this.timezone)}` : '';
    }

    get ausenciasAtualizadoTexto() {
        return this.ausenciasAtualizadoEm ? `Atualizado em ${formatarInstante(this.ausenciasAtualizadoEm, this.timezone)}` : '';
    }

    get disponibilidadeVazia() {
        const semanal = this.dispo?.semanal;
        if (!Array.isArray(semanal) || semanal.length === 0) return true;
        return semanal.every((d) => d?.available === null || d?.available === undefined);
    }

    get diasDispoView() {
        const semanal = Array.isArray(this.dispo?.semanal) ? this.dispo.semanal : [];
        const pedido = this.dispo?.pedido && typeof this.dispo.pedido === 'object' ? this.dispo.pedido : null;
        const pedidoDias = Array.isArray(pedido?.dias) ? pedido.dias : [];
        return DIAS_SEMANA_LONGO.map((diaLongo, idx) => {
            const day = idx + 1;
            const atual = semanal.find((d) => Number(d?.day) === day) ?? null;
            const pedidoDia = pedido ? (pedidoDias.find((d) => Number(d?.day) === day) ?? null) : null;
            const atualTexto = formatarValorDia(atual);
            return {
                day,
                diaLongo,
                atualTexto,
                atualLeitor: atualTexto === DIA_SEM_DEFINICAO ? ROTULO_LEITOR_SEM_HORARIO : atualTexto,
                atualEhVazio: atualTexto === DIA_SEM_DEFINICAO,
                pedidoTexto: pedido ? `Pedido: ${formatarValorDia(pedidoDia)}` : null,
                pedidoEhVazio: pedido ? formatarValorDia(pedidoDia) === DIA_SEM_DEFINICAO : false,
            };
        });
    }

    get temPedidoPendente() {
        return this.dispo?.pedido?.status === 'pendente';
    }

    get temPedidoRecusado() {
        return this.dispo?.pedido?.status === 'recusado';
    }

    get pedidoStatusRotulo() {
        return rotuloStatusPedido(this.dispo?.pedido?.status);
    }

    get pedidoEnviadoTexto() {
        const v = this.dispo?.pedido?.enviado_em;
        return v ? `Pedido em ${formatarInstante(v, this.timezone)}` : null;
    }

    get pedidoRevisadoTexto() {
        const v = this.dispo?.pedido?.revisado_em;
        return v ? `Revisado em ${formatarInstante(v, this.timezone)}` : null;
    }

    get pedidoMotivoRecusa() {
        const m = this.dispo?.pedido?.motivo_recusa;
        return typeof m === 'string' && m.trim() ? m.trim() : null;
    }

    get ausenciasView() {
        return (this.ausencias ?? []).map((a) => {
            const motivo = typeof a?.motivo === 'string' && a.motivo.trim() ? a.motivo.trim() : null;
            const motivoRecusa = typeof a?.motivo_recusa === 'string' && a.motivo_recusa.trim() ? a.motivo_recusa.trim() : null;
            const origem = rotuloOrigem(a?.criado_por_tipo);
            return {
                id: a?.id,
                original: a,
                periodo: `${formatarData(a?.de)} a ${formatarData(a?.ate)}`,
                status: a?.status ?? null,
                statusRotulo: rotuloStatusAfastamento(a?.status),
                motivo,
                motivoRecusa,
                origemTexto: `Origem: ${origem}`,
                pendente: a?.status === 'pendente',
            };
        });
    }

    get ausenciasVazia() {
        return !this.ausenciasCarregando && !this.ausenciasErro && (this.ausencias ?? []).length === 0;
    }

    @action
    async carregarEscala(event) {
        event?.preventDefault?.();
        if (!this.motoristaSel) return;
        await Promise.all([this._carregarDisponibilidade(), this._carregarAusencias()]);
    }

    async _carregarDisponibilidade() {
        if (!this.motoristaSel) return;
        const token = ++this._tokenDispo;
        this.dispoCarregando = true;
        this.dispoErro = null;
        this.dispoSucesso = null;
        try {
            const res = await listarDisponibilidadeP4204({ motorista: this.motoristaSel }, this.ctx);
            if (token !== this._tokenDispo || this.isDestroyed || this.isDestroying) return;
            this._aplicarTimezoneMeta(res.meta);
            const item = (res.itens ?? []).find((i) => i?.motorista_id === this.motoristaSel) ?? (res.itens ?? [])[0] ?? null;
            this.dispo = item;
            this.dispoMeta = res.meta ?? null;
            this.dispoAtualizadoEm = isoAgora();
            this._marcarCarregado('escala');
        } catch (erro) {
            if (token !== this._tokenDispo || this.isDestroyed || this.isDestroying) return;
            const tratado = this._erroCargaPara('escala', erro, 'motorista');
            if (tratado.desativado) return;
            this.dispoErro = tratado;
            this.dispo = null;
        } finally {
            if (token === this._tokenDispo) this.dispoCarregando = false;
        }
    }

    async _carregarAusencias() {
        if (!this.motoristaSel) return;
        const token = ++this._tokenAusencias;
        this.ausenciasCarregando = true;
        this.ausenciasErro = null;
        this.afastamentoSucesso = null;
        try {
            const res = await listarAusenciasP4204({ motorista: this.motoristaSel }, this.ctx);
            if (token !== this._tokenAusencias || this.isDestroyed || this.isDestroying) return;
            this.ausencias = res.itens ?? [];
            this.ausenciasMeta = res.meta ?? null;
            this.ausenciasAtualizadoEm = isoAgora();
        } catch (erro) {
            if (token !== this._tokenAusencias || this.isDestroyed || this.isDestroying) return;
            const tratado = this._erroCargaPara('afastamentos', erro, 'motorista');
            if (tratado.desativado) return;
            this.ausenciasErro = tratado;
            this.ausencias = [];
        } finally {
            if (token === this._tokenAusencias) this.ausenciasCarregando = false;
        }
    }

    @action
    recarregarAusencias() {
        this._carregarAusencias();
    }

    @action
    recarregarDisponibilidade() {
        this._carregarDisponibilidade();
    }

    @action
    abrirEditarHorarios(event) {
        if (!this.podeGerir) return;
        this._gatilho = event?.currentTarget ?? (typeof document !== 'undefined' ? document.activeElement : null);
        this._prepararDialogo('horarios-editar');
        const semanal = Array.isArray(this.dispo?.semanal) ? this.dispo.semanal : [];
        this.formHorarios = DIAS_SEMANA_LONGO.map((diaLongo, idx) => {
            const day = idx + 1;
            const atual = semanal.find((d) => Number(d?.day) === day) ?? null;
            const estado = atual?.available === true ? 'disponivel' : atual?.available === false ? 'folga' : 'nao_definido';
            return {
                day,
                diaLongo,
                estado,
                de: estado === 'disponivel' ? (atual?.from ?? '') : '',
                ate: estado === 'disponivel' ? (atual?.to ?? '') : '',
                erroDe: null,
                erroAte: null,
                erro: null,
            };
        });
        this._focoHorarioId = null;
    }

    @action
    alterarDispoDia(indice, event) {
        const estado = event?.target?.value ?? 'nao_definido';
        this.formHorarios = this.formHorarios.map((row, i) => (i === indice ? { ...row, estado, erro: null, erroDe: null, erroAte: null } : row));
        if (this.dialogoErro) this.dialogoErro = null;
    }

    @action
    alterarHoraDia(indice, campo, event) {
        const valor = event?.target?.value ?? '';
        this.formHorarios = this.formHorarios.map((row, i) =>
            i === indice ? { ...row, [campo === 'de' ? 'de' : 'ate']: valor, [campo === 'de' ? 'erroDe' : 'erroAte']: null, erro: null } : row
        );
        if (this.dialogoErro) this.dialogoErro = null;
    }

    @action
    abrirAcaoEscala(tipo, event) {
        if (!this.podeGerir) return;
        this._abrirDialogo(tipo, this.dispo, event);
        this.dialogoMotivo = '';
    }

    @action
    abrirAfastamentoAdicionar(event) {
        if (!this.podeGerir) return;
        this._gatilho = event?.currentTarget ?? (typeof document !== 'undefined' ? document.activeElement : null);
        this._prepararDialogo('afastamento-adicionar');
        this.formAfastamento = { de: '', ate: '', motivo: '' };
    }

    @action
    atualizarCampoAfastamento(campo, event) {
        this.formAfastamento = { ...this.formAfastamento, [campo]: event?.target?.value ?? '' };
        if (this.dialogoErrosCampo && this.dialogoErrosCampo[campo]) {
            const copia = { ...this.dialogoErrosCampo };
            delete copia[campo];
            this.dialogoErrosCampo = copia;
        }
        if (this.dialogoErro) this.dialogoErro = null;
    }

    @action
    abrirAcaoAfastamento(tipo, ausenciaOriginal, event) {
        if (!this.podeGerir || !ausenciaOriginal) return;
        this._abrirDialogo(tipo, ausenciaOriginal, event);
        this.dialogoMotivo = '';
    }

    /* -- Auditoria ---------------------------------------------------------- */

    get auditoriaView() {
        return (this.auditoriaItens ?? []).map((item, idx) => ({
            chave: idx,
            quando: formatarInstante(item?.criado_em, this.timezone),
            quem: rotuloAtorAuditoria(item?.ator_tipo),
            oque: rotuloAcaoAuditoria(item?.acao),
            recurso: rotuloRecursoAuditoria(item?.recurso),
        }));
    }

    get auditoriaVazia() {
        return this.auditoriaCarregada && !this.auditoriaCarregando && !this.auditoriaErro && (this.auditoriaItens ?? []).length === 0;
    }

    get auditoriaTemMais() {
        return Boolean(this.auditoriaMeta?.tem_mais && this.auditoriaMeta?.cursor);
    }

    @action
    atualizarLimiteAuditoria(event) {
        this.auditoriaLimite = event?.target?.value ?? '';
        this.auditoriaErroLimite = null;
    }

    @action
    async carregarAuditoria(event) {
        event?.preventDefault?.();
        const bruto = String(this.auditoriaLimite ?? '').trim();
        if (!/^\d+$/.test(bruto) || Number(bruto) < LIMITE_AUDITORIA_MIN || Number(bruto) > LIMITE_AUDITORIA_MAX) {
            this.auditoriaErroLimite = `Informe um número inteiro entre ${LIMITE_AUDITORIA_MIN} e ${LIMITE_AUDITORIA_MAX}.`;
            return;
        }
        this.auditoriaErroLimite = null;
        this._auditoriaLimiteUsado = Number(bruto);
        await this._buscarAuditoria({ mais: false });
    }

    async _buscarAuditoria({ mais = false } = {}) {
        const token = ++this._tokenAuditoria;
        if (!mais) {
            this.auditoriaCarregando = true;
            this.auditoriaErro = null;
            this.auditoriaErroMais = null;
            this.auditoriaItens = [];
            this.auditoriaMeta = null;
            this.auditoriaCarregada = false;
        } else {
            this.auditoriaMaisCarregando = true;
            this.auditoriaErroMais = null;
        }
        try {
            const res = await listarAuditoriaP4204({ limite: this._auditoriaLimiteUsado || LIMITE_AUDITORIA_PADRAO, cursor: mais ? (this.auditoriaMeta?.cursor ?? null) : null }, this.ctx);
            if (token !== this._tokenAuditoria || this.isDestroyed || this.isDestroying) return;
            this.auditoriaItens = mais ? [...this.auditoriaItens, ...(res.itens ?? [])] : (res.itens ?? []);
            this.auditoriaMeta = res.meta ?? null;
            this.auditoriaCarregada = true;
            this._marcarCarregado('alteracoes');
        } catch (erro) {
            if (token !== this._tokenAuditoria || this.isDestroyed || this.isDestroying) return;
            const e = extrairMensagemErro(erro);
            if (e.status === 404 && e.codigo === 'modulo_desativado') {
                this.desativado = true;
                return;
            }
            const tratado = this._erroCargaPara('alteracoes', erro, 'turno');
            if (tratado.desativado) return;
            if (mais) this.auditoriaErroMais = tratado;
            else {
                this.auditoriaErro = tratado;
                this.auditoriaCarregada = false;
            }
        } finally {
            if (token === this._tokenAuditoria) {
                this.auditoriaCarregando = false;
                this.auditoriaMaisCarregando = false;
            }
        }
    }

    @action
    carregarMaisAuditoria() {
        if (this.auditoriaMaisCarregando || this.auditoriaCarregando || !this.auditoriaTemMais) return;
        this._buscarAuditoria({ mais: true });
    }

    @action
    tentarAuditoriaNovamente() {
        this.auditoriaErroMais = null;
        if (this.auditoriaErro) {
            this.auditoriaErro = null;
            this.carregarAuditoria();
        } else {
            this.carregarMaisAuditoria();
        }
    }

    /* -- Diálogos ----------------------------------------------------------- */

    get dialogoTitulo() {
        const nome = this.nomeMotoristaSelecionado;
        switch (this.dialogoTipo) {
            case 'turno-novo':
                return 'Adicionar turno';
            case 'turno-editar':
                return 'Editar turno';
            case 'turno-publicar':
                return CONFIRMACOES.publicarTurno;
            case 'turno-iniciar':
                return CONFIRMACOES.iniciarTurno;
            case 'turno-concluir':
                return CONFIRMACOES.concluirTurno;
            case 'turno-cancelar':
                return CONFIRMACOES.cancelarTurno;
            case 'intervalo-iniciar':
                return CONFIRMACOES.iniciarIntervalo(nome);
            case 'intervalo-encerrar':
                return CONFIRMACOES.encerrarIntervalo(nome);
            case 'intervalo-cancelar':
                return CONFIRMACOES.cancelarIntervalo;
            case 'jornada-iniciar':
                return CONFIRMACOES.iniciarJornada(nome);
            case 'jornada-encerrar':
                return CONFIRMACOES.encerrarJornada(nome);
            case 'horas-aprovar':
                return CONFIRMACOES.aprovarHoras;
            case 'horas-recusar':
                return CONFIRMACOES.recusarHorarios;
            case 'horarios-editar':
                return 'Editar horários';
            case 'afastamento-adicionar':
                return 'Adicionar afastamento';
            case 'afastamento-aprovar':
                return CONFIRMACOES.aprovarAfastamento;
            case 'afastamento-recusar':
                return CONFIRMACOES.recusarAfastamento;
            case 'afastamento-cancelar':
                return CONFIRMACOES.cancelarAfastamento;
            default:
                return 'Turnos e horas';
        }
    }

    get dialogoEhTurnoForm() {
        return this.dialogoTipo === 'turno-novo' || this.dialogoTipo === 'turno-editar';
    }

    get dialogoTurnoPublicadoEmTexto() {
        const v = this.dialogoAlvo?.publicado_em;
        return v ? `Publicado em ${formatarInstante(v, this.timezone)}` : null;
    }

    get dialogoFusoTexto() {
        return TEXTO_FUSO_FORMULARIO(this.timezone);
    }

    get dialogoMotivoErro() {
        return this.dialogoErrosCampo?.motivo || this.dialogoErrosCampo?.motivo_recusa || null;
    }

    @action
    atualizarDialogoMotivo(event) {
        this.dialogoMotivo = event?.target?.value ?? '';
        if (this.dialogoErro) this.dialogoErro = null;
        if (this.dialogoErrosCampo && (this.dialogoErrosCampo.motivo || this.dialogoErrosCampo.motivo_recusa)) {
            const copia = { ...this.dialogoErrosCampo };
            delete copia.motivo;
            delete copia.motivo_recusa;
            this.dialogoErrosCampo = copia;
        }
    }

    @action
    atualizarDialogoDuracao(event) {
        this.dialogoDuracao = event?.target?.value ?? '';
        if (this.dialogoErro) this.dialogoErro = null;
        if (this.dialogoErrosCampo?.duracao_prevista_min) {
            const copia = { ...this.dialogoErrosCampo };
            delete copia.duracao_prevista_min;
            this.dialogoErrosCampo = copia;
        }
    }

    _prepararDialogo(tipo, alvo = null) {
        this.dialogoTipo = tipo;
        this.dialogoAlvo = alvo;
        this.dialogoEnviando = false;
        this.dialogoErro = null;
        this.dialogoErrosCampo = {};
        this.dialogoMotivo = '';
        this._assinaturaChave = null;
        this._chaveAtual = null;
        this._reutilizarChave = false;
        this._focoHorarioId = null;
        this._instanteAcaoDialogo = null;
    }

    _instanteAcao() {
        if (!this._instanteAcaoDialogo) this._instanteAcaoDialogo = isoAgora();
        return this._instanteAcaoDialogo;
    }

    _abrirDialogo(tipo, alvo = null, event = null) {
        this._gatilho = event?.currentTarget ?? (typeof document !== 'undefined' ? document.activeElement : null);
        this._prepararDialogo(tipo, alvo);
    }

    @action
    fecharDialogo() {
        if (this.dialogoEnviando) return;
        this._fecharDialogoInterno(true);
    }

    _fecharDialogoInterno(restaurarFoco) {
        this.dialogoTipo = null;
        this.dialogoAlvo = null;
        this.dialogoErro = null;
        this.dialogoErrosCampo = {};
        this.dialogoMotivo = '';
        this.dialogoDuracao = '';
        this.dialogoEnviando = false;
        this._assinaturaChave = null;
        this._chaveAtual = null;
        this._reutilizarChave = false;
        this._focoHorarioId = null;
        this._instanteAcaoDialogo = null;
        if (!restaurarFoco) return;
        const gatilho = this._gatilho;
        this._gatilho = null;
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            if (gatilho && gatilho.isConnected) focarElemento(gatilho);
            else {
                const aba = document.getElementById(`nexus-p42-04-aba-${this.secao}`);
                if (aba && aba.getClientRects().length) focarElemento(aba);
                else {
                    const seletor = document.getElementById('nexus-p42-04-seletor-secao');
                    if (seletor) focarElemento(seletor);
                }
            }
        });
    }

    @action
    focarModal() {
        focarInicialNoModal();
    }

    @action
    tratarTecladoModal(event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            this.fecharDialogo();
            return;
        }
        prenderNoFoco(event);
    }

    _obterChave(assinatura) {
        if (this._reutilizarChave && this._assinaturaChave === assinatura && this._chaveAtual) return this._chaveAtual;
        return gerarIdempotencyKeyP4204();
    }

    _registrarErroDialogo(erro, { assinatura = null, chave = null } = {}) {
        const e = extrairMensagemErro(erro);
        const retryavel = e.status === 0 || e.status >= 500;
        if (retryavel && assinatura && chave) {
            this._reutilizarChave = true;
            this._assinaturaChave = assinatura;
            this._chaveAtual = chave;
        } else {
            this._reutilizarChave = false;
            this._assinaturaChave = null;
            this._chaveAtual = null;
        }
        const campos = errosCampoNormalizados(e.erros);
        this.dialogoErrosCampo = campos;
        this._aplicarCamposEmLinhas(campos, e.erros);
        this.dialogoErro = {
            status: e.status,
            codigo: e.codigo,
            mensagem: e.mensagem || ERRO_SALVAR,
            recarregar: this._ofereceRecarregar(e),
        };
        if (e.status === 404 && e.codigo === 'modulo_desativado') {
            this._fecharDialogoInterno(false);
            this.desativado = true;
            return;
        }
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            if (this._focarPrimeiroCampoInvalido()) return;
            const alerta = document.querySelector('[data-test-p4204-dialogo-erro]');
            if (alerta) {
                if (!alerta.hasAttribute('tabindex')) alerta.setAttribute('tabindex', '-1');
                focarElemento(alerta);
                return;
            }
            const inicial = document.querySelector('.nexus-p42-04-modal [data-foco-inicial]');
            if (inicial) focarElemento(inicial);
        });
    }

    _ofereceRecarregar(e) {
        if (e.status === 404) return true;
        return ['conflito_de_versao', 'transicao_invalida', 'sem_pedido_pendente', 'ausencia_ja_revisada', 'intervalo_encerrado', 'jornada_encerrada'].includes(e.codigo);
    }

    _aplicarCamposEmLinhas(campos, originais) {
        if (this.dialogoTipo !== 'horarios-editar') return;
        const chaves = Object.keys(originais ?? {});
        if (!chaves.length) return;
        let rowIdx = 0;
        let campo = 'de';
        for (const chave of chaves) {
            if (chave.startsWith('semanal')) {
                const m = /^semanal(?:\.|\[)(\d+)(?:\]|\.)?(.*)$/.exec(chave);
                if (m) {
                    const idx = Number(m[1]);
                    rowIdx = idx >= 0 && idx < 7 ? idx : 0;
                    campo = /to|fim|ate/i.test(m[2] ?? '') ? 'ate' : 'de';
                } else {
                    rowIdx = 0;
                    campo = /to|fim|ate/i.test(chave) ? 'ate' : 'de';
                }
                break;
            }
        }
        const msg = campos[chaves[0]] || MENSAGENS_CAMPO.invalido;
        this.formHorarios = this.formHorarios.map((row, i) => {
            if (i !== rowIdx) return row;
            return { ...row, erro: msg, erroDe: campo === 'de' ? msg : row.erroDe, erroAte: campo === 'ate' ? msg : row.erroAte };
        });
        this._focoHorarioId = `nexus-p42-04-horario-${rowIdx + 1}-${campo}`;
    }

    _focarPrimeiroCampoInvalido() {
        if (typeof document === 'undefined') return false;
        if (this.dialogoTipo === 'horarios-editar') {
            const row = (this.formHorarios ?? []).find((r) => r.erroDe || r.erroAte || r.erro);
            if (row) {
                const campo = row.erroDe ? 'de' : 'ate';
                const id = this._focoHorarioId || `nexus-p42-04-horario-${row.day}-${campo}`;
                focarElemento(document.getElementById(id));
                return true;
            }
        }
        const chaves = Object.keys(this.dialogoErrosCampo ?? {});
        if (!chaves.length) return false;
        const campo = chaves[0];
        const ids = {
            titulo: 'nexus-p42-04-turno-titulo',
            inicio_em: 'nexus-p42-04-turno-inicio',
            fim_em: 'nexus-p42-04-turno-fim',
            notas: 'nexus-p42-04-turno-notas',
            duracao_prevista_min: 'nexus-p42-04-intervalo-duracao',
            motivo: 'nexus-p42-04-dialogo-motivo',
            motivo_recusa: 'nexus-p42-04-dialogo-motivo',
            de: 'nexus-p42-04-afastamento-de',
            ate: 'nexus-p42-04-afastamento-ate',
        };
        const id = ids[campo] || (campo.startsWith('semanal') ? 'nexus-p42-04-horario-1-de' : null);
        if (id) {
            focarElemento(document.getElementById(id));
            return true;
        }
        return false;
    }

    @action
    async recarregarAposConflito() {
        const tipo = this.dialogoTipo;
        this._fecharDialogoInterno(false);
        if (!tipo) return;
        if (tipo.startsWith('turno')) await this.carregarTurnos();
        else if (tipo.startsWith('intervalo')) await this.carregarIntervalos();
        else if (tipo.startsWith('jornada') || tipo === 'horas-aprovar' || tipo === 'horas-recusar') await this.carregarHorasCompleto();
        else if (tipo === 'horarios-editar') await this._carregarDisponibilidade();
        else if (tipo.startsWith('afastamento')) await this._carregarAusencias();
    }

    @action
    async submeterDialogo(event) {
        event?.preventDefault?.();
        if (this.dialogoEnviando || !this.dialogoTipo) return;
        const tipo = this.dialogoTipo;
        if (tipo === 'turno-novo') return this._enviarTurnoNovo();
        if (tipo === 'turno-editar') return this._enviarTurnoEditar();
        if (tipo === 'turno-publicar' || tipo === 'turno-iniciar' || tipo === 'turno-concluir' || tipo === 'turno-cancelar') return this._enviarAcaoTurno(tipo);
        if (tipo === 'intervalo-iniciar') return this._enviarIntervaloIniciar();
        if (tipo === 'intervalo-encerrar') return this._enviarIntervaloEncerrar();
        if (tipo === 'intervalo-cancelar') return this._enviarIntervaloCancelar();
        if (tipo === 'jornada-iniciar') return this._enviarJornadaIniciar();
        if (tipo === 'jornada-encerrar') return this._enviarJornadaEncerrar();
        if (tipo === 'horas-aprovar') return this._enviarHorasAprovar();
        if (tipo === 'horas-recusar') return this._enviarHorasRecusar();
        if (tipo === 'horarios-editar') return this._enviarHorarios();
        if (tipo === 'afastamento-adicionar') return this._enviarAfastamentoAdicionar();
        if (tipo === 'afastamento-aprovar') return this._enviarAfastamentoAprovar();
        if (tipo === 'afastamento-recusar') return this._enviarAfastamentoRecusar();
        if (tipo === 'afastamento-cancelar') return this._enviarAfastamentoCancelar();
    }

    _validarTurnoLocal() {
        const erros = {};
        if (!String(this.formTurno.inicioLocal ?? '').trim()) erros.inicio_em = MENSAGENS_CAMPO.inicio;
        else if (!localParaUtcIso(this.formTurno.inicioLocal, this.timezone)) erros.inicio_em = MENSAGENS_CAMPO.inicio;
        if (!String(this.formTurno.fimLocal ?? '').trim()) erros.fim_em = MENSAGENS_CAMPO.fim;
        else if (!localParaUtcIso(this.formTurno.fimLocal, this.timezone)) erros.fim_em = MENSAGENS_CAMPO.fim;
        if (Object.keys(erros).length) {
            this.dialogoErrosCampo = erros;
            this.dialogoErro = { status: 422, codigo: 'payload_invalido', mensagem: ERRO_422_GERAL, recarregar: false };
            next(() => this._focarPrimeiroCampoInvalido());
            return false;
        }
        return true;
    }

    async _enviarTurnoNovo() {
        if (!this._validarTurnoLocal()) return;
        const inicio = localParaUtcIso(this.formTurno.inicioLocal, this.timezone);
        const fim = localParaUtcIso(this.formTurno.fimLocal, this.timezone);
        const payload = {
            motorista_id: this.motoristaSel,
            inicio_em: inicio,
            fim_em: fim,
            publicar: Boolean(this.formTurno.publicar),
        };
        const titulo = String(this.formTurno.titulo ?? '').trim();
        const notas = String(this.formTurno.notas ?? '').trim();
        if (titulo) payload.titulo = titulo;
        if (notas) payload.notas = notas;
        const assinatura = JSON.stringify({ tipo: 'turno-novo', payload });
        const chave = this._obterChave(assinatura);
        this.dialogoEnviando = true;
        this.dialogoErro = null;
        this.dialogoErrosCampo = {};
        try {
            await criarTurnoP4204(payload, this.ctx, chave);
            this._aposSucessoDialogo();
            this.turnosSucesso = SUCESSOS.turnoCriado;
            this._fecharDialogoInterno(true);
            await this.carregarTurnos();
            this.turnosSucesso = SUCESSOS.turnoCriado;
        } catch (erro) {
            this._registrarErroDialogo(erro, { assinatura, chave });
        } finally {
            this.dialogoEnviando = false;
        }
    }

    async _enviarTurnoEditar() {
        const alvo = this.dialogoAlvo;
        if (!alvo?.id) return;
        if (!this._validarTurnoLocal()) return;
        const orig = this.formTurno._originais || {};
        const payload = { versao: Number(alvo.versao) || 1 };
        let alterou = false;
        const titulo = String(this.formTurno.titulo ?? '').trim();
        const notas = String(this.formTurno.notas ?? '').trim();
        if (titulo !== String(orig.titulo ?? '').trim()) {
            payload.titulo = titulo;
            alterou = true;
        }
        if (notas !== String(orig.notas ?? '').trim()) {
            payload.notas = notas;
            alterou = true;
        }
        if (this.formTurno.inicioLocal !== orig.inicioLocal) {
            payload.inicio_em = localParaUtcIso(this.formTurno.inicioLocal, this.timezone);
            alterou = true;
        }
        if (this.formTurno.fimLocal !== orig.fimLocal) {
            payload.fim_em = localParaUtcIso(this.formTurno.fimLocal, this.timezone);
            alterou = true;
        }
        if (!alterou) {
            this._fecharDialogoInterno(true);
            return;
        }
        const assinatura = JSON.stringify({ tipo: 'turno-editar', id: alvo.id, payload });
        const chave = this._obterChave(assinatura);
        this.dialogoEnviando = true;
        this.dialogoErro = null;
        this.dialogoErrosCampo = {};
        try {
            await editarTurnoP4204(alvo.id, payload, this.ctx, chave);
            this._aposSucessoDialogo();
            this.turnosSucesso = SUCESSOS.turnoAtualizado;
            this._fecharDialogoInterno(true);
            await this.carregarTurnos();
            this.turnosSucesso = SUCESSOS.turnoAtualizado;
        } catch (erro) {
            this._registrarErroDialogo(erro, { assinatura, chave });
        } finally {
            this.dialogoEnviando = false;
        }
    }

    async _enviarAcaoTurno(tipo) {
        const alvo = this.dialogoAlvo;
        if (!alvo?.id) return;
        const chaveTipo = tipo.replace('turno-', '');
        let payload = {};
        if (tipo === 'turno-iniciar' || tipo === 'turno-concluir') {
            payload = { versao: Number(alvo.versao) || 1, status: tipo === 'turno-iniciar' ? 'em_andamento' : 'concluido' };
        } else if (tipo === 'turno-cancelar') {
            const motivo = String(this.dialogoMotivo ?? '').trim();
            payload = { ...(motivo ? { motivo } : {}) };
        }
        const assinatura = JSON.stringify({ tipo, id: alvo.id, payload });
        const chave = this._obterChave(assinatura);
        this.dialogoEnviando = true;
        this.dialogoErro = null;
        this.dialogoErrosCampo = {};
        try {
            if (tipo === 'turno-publicar') await publicarTurnoP4204(alvo.id, this.ctx, chave);
            else if (tipo === 'turno-cancelar') await cancelarTurnoP4204(alvo.id, payload, this.ctx, chave);
            else await editarTurnoP4204(alvo.id, payload, this.ctx, chave);
            const mapa = {
                publicar: SUCESSOS.turnoPublicado,
                iniciar: SUCESSOS.turnoIniciado,
                concluir: SUCESSOS.turnoConcluido,
                cancelar: SUCESSOS.turnoCancelado,
            };
            const sucesso = mapa[chaveTipo] || SUCESSOS.turnoAtualizado;
            this._aposSucessoDialogo();
            this._fecharDialogoInterno(true);
            await this.carregarTurnos();
            this.turnosSucesso = sucesso;
        } catch (erro) {
            this._registrarErroDialogo(erro, { assinatura, chave });
        } finally {
            this.dialogoEnviando = false;
        }
    }

    _aposSucessoDialogo() {
        this._assinaturaChave = null;
        this._chaveAtual = null;
        this._reutilizarChave = false;
    }

    async _enviarIntervaloIniciar() {
        const bruto = String(this.dialogoDuracao ?? '').trim();
        let duracao = null;
        if (bruto) {
            if (!/^\d+$/.test(bruto) || Number(bruto) < 1 || Number(bruto) > 240) {
                this.dialogoErrosCampo = { duracao_prevista_min: MENSAGENS_CAMPO.duracao_prevista };
                next(() => this._focarPrimeiroCampoInvalido());
                return;
            }
            duracao = Number(bruto);
        }
        const payload = { motorista_id: this.motoristaSel, duracao_prevista_min: duracao };
        const assinatura = JSON.stringify({ tipo: 'intervalo-iniciar', payload });
        const chave = this._obterChave(assinatura);
        this.dialogoEnviando = true;
        this.dialogoErro = null;
        this.dialogoErrosCampo = {};
        try {
            await iniciarIntervaloP4204(payload, this.ctx, chave);
            this._aposSucessoDialogo();
            this._fecharDialogoInterno(true);
            await this.carregarIntervalos();
            this.intervalosSucesso = SUCESSOS.intervaloIniciado;
        } catch (erro) {
            this._registrarErroDialogo(erro, { assinatura, chave });
        } finally {
            this.dialogoEnviando = false;
        }
    }

    async _enviarIntervaloEncerrar() {
        const alvo = this.dialogoAlvo || this.intervaloAberto;
        if (!alvo?.id) return;
        const assinatura = JSON.stringify({ tipo: 'intervalo-encerrar', id: alvo.id });
        const chave = this._obterChave(assinatura);
        this.dialogoEnviando = true;
        this.dialogoErro = null;
        this.dialogoErrosCampo = {};
        try {
            await encerrarIntervaloP4204(alvo.id, this._instanteAcao(), this.ctx, chave);
            this._aposSucessoDialogo();
            this._fecharDialogoInterno(true);
            await this.carregarIntervalos();
            this.intervalosSucesso = SUCESSOS.intervaloEncerrado;
        } catch (erro) {
            this._registrarErroDialogo(erro, { assinatura, chave });
        } finally {
            this.dialogoEnviando = false;
        }
    }

    async _enviarIntervaloCancelar() {
        const alvo = this.dialogoAlvo || this.intervaloAberto;
        if (!alvo?.id) return;
        const assinatura = JSON.stringify({ tipo: 'intervalo-cancelar', id: alvo.id });
        const chave = this._obterChave(assinatura);
        this.dialogoEnviando = true;
        this.dialogoErro = null;
        this.dialogoErrosCampo = {};
        try {
            await cancelarIntervaloP4204(alvo.id, this.ctx, chave);
            this._aposSucessoDialogo();
            this._fecharDialogoInterno(true);
            await this.carregarIntervalos();
            this.intervalosSucesso = SUCESSOS.intervaloCancelado;
        } catch (erro) {
            this._registrarErroDialogo(erro, { assinatura, chave });
        } finally {
            this.dialogoEnviando = false;
        }
    }

    async _enviarJornadaIniciar() {
        const payload = { motorista_id: this.motoristaSel };
        const assinatura = JSON.stringify({ tipo: 'jornada-iniciar', payload });
        const chave = this._obterChave(assinatura);
        this.dialogoEnviando = true;
        this.dialogoErro = null;
        this.dialogoErrosCampo = {};
        try {
            await iniciarJornadaP4204(payload, this.ctx, chave);
            this._aposSucessoDialogo();
            this._fecharDialogoInterno(true);
            await this.carregarHorasCompleto();
            this.horasSucesso = SUCESSOS.jornadaIniciada;
        } catch (erro) {
            this._registrarErroDialogo(erro, { assinatura, chave });
        } finally {
            this.dialogoEnviando = false;
        }
    }

    async _enviarJornadaEncerrar() {
        const alvo = this.dialogoAlvo || this.jornadaAberta;
        if (!alvo?.id) return;
        const assinatura = JSON.stringify({ tipo: 'jornada-encerrar', id: alvo.id });
        const chave = this._obterChave(assinatura);
        this.dialogoEnviando = true;
        this.dialogoErro = null;
        this.dialogoErrosCampo = {};
        try {
            await encerrarJornadaP4204(alvo.id, this._instanteAcao(), this.ctx, chave);
            this._aposSucessoDialogo();
            this._fecharDialogoInterno(true);
            await this.carregarHorasCompleto();
            this.horasSucesso = SUCESSOS.jornadaEncerrada;
        } catch (erro) {
            this._registrarErroDialogo(erro, { assinatura, chave });
        } finally {
            this.dialogoEnviando = false;
        }
    }

    async _enviarHorasAprovar() {
        const assinatura = JSON.stringify({ tipo: 'horas-aprovar', motorista: this.motoristaSel });
        const chave = this._obterChave(assinatura);
        this.dialogoEnviando = true;
        this.dialogoErro = null;
        this.dialogoErrosCampo = {};
        try {
            await aprovarHorariosP4204(this.motoristaSel, this.ctx, chave);
            this._aposSucessoDialogo();
            this._fecharDialogoInterno(true);
            await this._carregarDisponibilidade();
            this.dispoSucesso = SUCESSOS.horariosAprovados;
        } catch (erro) {
            this._registrarErroDialogo(erro, { assinatura, chave });
        } finally {
            this.dialogoEnviando = false;
        }
    }

    async _enviarHorasRecusar() {
        const motivo = String(this.dialogoMotivo ?? '').trim();
        const payload = motivo ? { motivo } : {};
        const assinatura = JSON.stringify({ tipo: 'horas-recusar', motorista: this.motoristaSel, payload });
        const chave = this._obterChave(assinatura);
        this.dialogoEnviando = true;
        this.dialogoErro = null;
        this.dialogoErrosCampo = {};
        try {
            await recusarHorariosP4204(this.motoristaSel, payload, this.ctx, chave);
            this._aposSucessoDialogo();
            this._fecharDialogoInterno(true);
            await this._carregarDisponibilidade();
            this.dispoSucesso = SUCESSOS.horariosRecusados;
        } catch (erro) {
            this._registrarErroDialogo(erro, { assinatura, chave });
        } finally {
            this.dialogoEnviando = false;
        }
    }

    _validarHorariosLocal() {
        const linhas = [...(this.formHorarios ?? [])];
        let primeiroId = null;
        const regexHora = /^([01]\d|2[0-3]):[0-5]\d$/;
        const novas = linhas.map((row) => {
            if (row.estado !== 'disponivel') return { ...row, erro: null, erroDe: null, erroAte: null };
            let erroDe = null;
            let erroAte = null;
            const de = String(row.de ?? '').trim();
            const ate = String(row.ate ?? '').trim();
            if (!de || !ate) {
                erroDe = MENSAGENS_CAMPO.horario_inicio_fim;
            } else if (!regexHora.test(de) || !regexHora.test(ate)) {
                erroDe = MENSAGENS_CAMPO.hora;
            } else if (ate <= de) {
                erroAte = MENSAGENS_CAMPO.ordem;
            }
            if (erroDe || erroAte) {
                if (!primeiroId) primeiroId = `nexus-p42-04-horario-${row.day}-${erroAte ? 'ate' : 'de'}`;
                return { ...row, de, ate, erroDe, erroAte, erro: erroAte || erroDe };
            }
            return { ...row, de, ate, erroDe: null, erroAte: null, erro: null };
        });
        this.formHorarios = novas;
        if (primeiroId) {
            this.dialogoErro = { status: 422, codigo: 'payload_invalido', mensagem: ERRO_422_GERAL, recarregar: false };
            this._focoHorarioId = primeiroId;
            next(() => focarElemento(document.getElementById(primeiroId)));
            return false;
        }
        return true;
    }

    async _enviarHorarios() {
        if (!this._validarHorariosLocal()) return;
        const semanal = (this.formHorarios ?? []).map((row) => {
            if (row.estado === 'disponivel') {
                return { day: row.day, available: true, from: String(row.de).trim(), to: String(row.ate).trim() };
            }
            if (row.estado === 'folga') return { day: row.day, available: false, from: null, to: null };
            return { day: row.day, available: null, from: null, to: null };
        });
        const payload = { motorista: this.motoristaSel, semanal };
        const assinatura = JSON.stringify({ tipo: 'horarios-editar', payload });
        const chave = this._obterChave(assinatura);
        this.dialogoEnviando = true;
        this.dialogoErro = null;
        this.dialogoErrosCampo = {};
        try {
            await salvarDisponibilidadeP4204(this.motoristaSel, semanal, this.ctx, chave);
            this._aposSucessoDialogo();
            this._fecharDialogoInterno(true);
            await this._carregarDisponibilidade();
            this.dispoSucesso = SUCESSOS.horariosAtualizados;
        } catch (erro) {
            this._registrarErroDialogo(erro, { assinatura, chave });
        } finally {
            this.dialogoEnviando = false;
        }
    }

    async _enviarAfastamentoAdicionar() {
        const de = String(this.formAfastamento.de ?? '').trim();
        const ate = String(this.formAfastamento.ate ?? '').trim();
        const motivo = String(this.formAfastamento.motivo ?? '').trim();
        const payload = { motorista_id: this.motoristaSel, de, ate, ...(motivo ? { motivo } : {}) };
        const assinatura = JSON.stringify({ tipo: 'afastamento-adicionar', payload });
        const chave = this._obterChave(assinatura);
        this.dialogoEnviando = true;
        this.dialogoErro = null;
        this.dialogoErrosCampo = {};
        try {
            await criarAusenciaP4204(payload, this.ctx, chave);
            this._aposSucessoDialogo();
            this._fecharDialogoInterno(true);
            await this._carregarAusencias();
            this.afastamentoSucesso = SUCESSOS.afastamentoAdicionado;
        } catch (erro) {
            this._registrarErroDialogo(erro, { assinatura, chave });
        } finally {
            this.dialogoEnviando = false;
        }
    }

    async _enviarAfastamentoAprovar() {
        const alvo = this.dialogoAlvo;
        if (!alvo?.id) return;
        const assinatura = JSON.stringify({ tipo: 'afastamento-aprovar', id: alvo.id });
        const chave = this._obterChave(assinatura);
        this.dialogoEnviando = true;
        this.dialogoErro = null;
        this.dialogoErrosCampo = {};
        try {
            await aprovarAusenciaP4204(alvo.id, this.ctx, chave);
            this._aposSucessoDialogo();
            this._fecharDialogoInterno(true);
            await this._carregarAusencias();
            this.afastamentoSucesso = SUCESSOS.afastamentoAprovado;
        } catch (erro) {
            this._registrarErroDialogo(erro, { assinatura, chave });
        } finally {
            this.dialogoEnviando = false;
        }
    }

    async _enviarAfastamentoRecusar() {
        const alvo = this.dialogoAlvo;
        if (!alvo?.id) return;
        const motivo = String(this.dialogoMotivo ?? '').trim();
        const payload = motivo ? { motivo } : {};
        const assinatura = JSON.stringify({ tipo: 'afastamento-recusar', id: alvo.id, payload });
        const chave = this._obterChave(assinatura);
        this.dialogoEnviando = true;
        this.dialogoErro = null;
        this.dialogoErrosCampo = {};
        try {
            await recusarAusenciaP4204(alvo.id, payload, this.ctx, chave);
            this._aposSucessoDialogo();
            this._fecharDialogoInterno(true);
            await this._carregarAusencias();
            this.afastamentoSucesso = SUCESSOS.afastamentoRecusado;
        } catch (erro) {
            this._registrarErroDialogo(erro, { assinatura, chave });
        } finally {
            this.dialogoEnviando = false;
        }
    }

    async _enviarAfastamentoCancelar() {
        const alvo = this.dialogoAlvo;
        if (!alvo?.id) return;
        const assinatura = JSON.stringify({ tipo: 'afastamento-cancelar', id: alvo.id });
        const chave = this._obterChave(assinatura);
        this.dialogoEnviando = true;
        this.dialogoErro = null;
        this.dialogoErrosCampo = {};
        try {
            await cancelarAusenciaP4204(alvo.id, this.ctx, chave);
            this._aposSucessoDialogo();
            this._fecharDialogoInterno(true);
            await this._carregarAusencias();
            this.afastamentoSucesso = SUCESSOS.afastamentoCancelado;
        } catch (erro) {
            this._registrarErroDialogo(erro, { assinatura, chave });
        } finally {
            this.dialogoEnviando = false;
        }
    }
}

function prenderNoFoco(event) {
    prenderFocoNoModal(event);
}
