/* Modificado/adicionado pela Expedição Nexus em 2027-01-01 (P4.2-08 UI — Operação ao vivo). */
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { action } from '@ember/object';
import { next } from '@ember/runloop';
import {
    LIMITE_AUDITORIA_MAX,
    LIMITE_AUDITORIA_MIN,
    MENSAGENS,
    P4208_BFF_BASE,
    PERIODOS_AO_VIVO,
    POLLING_MS,
    STATUS_AO_VIVO,
    VALIDADES_LINK,
    carregarAoVivo,
    carregarAuditoriaRastreio,
    carregarContextoConsole08,
    carregarLinks,
    carregarPosicoes,
    criarLinkRastreio,
    detalhesAuditoriaHumanos,
    erroNormalizado,
    errosCampoLink,
    formatarCoordenada,
    formatarDataHoraP4208,
    formatarGraus,
    formatarHoraP4208,
    formatarInteiro,
    formatarVelocidade,
    idadeHumana,
    mensagemErroAoVivo,
    mensagemErroAuditoriaRastreio,
    mensagemErroCriarLink,
    mensagemErroLinks,
    mensagemErroRevogarLink,
    revogarLinkRastreio,
    rotuloAcaoAuditoriaRastreio,
    rotuloAtorAuditoriaRastreio,
    rotuloStatusLink,
    rotuloStatusPedido,
} from '../../utils/nexus-p42-08';

const ICONES_STATUS = {
    created: 'clock',
    ready: 'clock',
    dispatched: 'paper-plane',
    started: 'truck',
    completed: 'circle-check',
    canceled: 'circle-xmark',
    cancelled: 'circle-xmark',
    failed: 'circle-xmark',
    attempt_failed: 'triangle-exclamation',
    returning: 'rotate-left',
    returned: 'rotate-left',
    sem_status: 'circle-dot',
};

const ABAS = ['ao-vivo', 'links', 'auditoria'];
const LIMITE_LINKS = 50;
const LIMITE_POSICOES = 200;

function focarElemento(el) {
    if (el && typeof el.focus === 'function') {
        if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'center', inline: 'nearest' });
        el.focus();
    }
}

function focarInicialNoModal() {
    next(() => {
        if (typeof document === 'undefined') return;
        const modal = document.querySelector('.nexus-p42-08-modal');
        if (!modal) return;
        const preferido = modal.querySelector('[data-foco-inicial]');
        if (preferido && !preferido.disabled) {
            focarElemento(preferido);
            return;
        }
        const focaveis = modal.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]');
        if (focaveis.length) focarElemento(focaveis[0]);
        else focarElemento(modal);
    });
}

function prenderFocoNoModal(event) {
    if (event.key !== 'Tab') return;
    const modal = typeof document !== 'undefined' ? document.querySelector('.nexus-p42-08-modal') : null;
    if (!modal) return;
    const focaveis = Array.from(modal.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]'));
    if (!focaveis.length) return;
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

function iconeStatus(status) {
    return ICONES_STATUS[String(status ?? '')] ?? 'circle-dot';
}

function semChave(objeto, chave) {
    const copia = { ...(objeto ?? {}) };
    delete copia[chave];
    return copia;
}

function isoDeDataLocal(valor) {
    const texto = String(valor ?? '').trim();
    if (!texto) return '';
    const d = new Date(texto);
    if (Number.isNaN(d.getTime())) return '';
    return d.toISOString();
}

function comporItemAoVivo(item) {
    const p = item.posicao;
    return {
        original: item,
        chave: item.chave,
        numero: item.pedido.numero,
        statusRotulo: rotuloStatusPedido(item.pedido.status),
        statusIcon: iconeStatus(item.pedido.status),
        motoristaNome: item.motorista.nome || 'Motorista',
        temPosicao: Boolean(p) && !item.sem_posicao,
        semPosicao: item.sem_posicao || !p,
        desatualizada: Boolean(p) && Boolean(p.desatualizada),
        idadeTexto: p && p.idade_s !== null && typeof p.idade_s !== 'undefined' ? idadeHumana(p.idade_s) : null,
        capturadaTexto: p ? formatarDataHoraP4208(p.capturada_em) : null,
        coordenadasTexto: p ? `${formatarCoordenada(p.latitude)}, ${formatarCoordenada(p.longitude)}` : null,
        velocidadeTexto: p ? formatarVelocidade(p.velocidade_kmh) : null,
        atualizadoTexto: formatarDataHoraP4208(item.pedido.atualizado_em),
    };
}

function comporPosicao(p) {
    return {
        dataHoraTexto: formatarDataHoraP4208(p.capturada_em),
        coordenadasTexto: `${formatarCoordenada(p.latitude)}, ${formatarCoordenada(p.longitude)}`,
        rumoTexto: p.direcao_graus !== null && typeof p.direcao_graus !== 'undefined' && Number.isFinite(p.direcao_graus) ? formatarGraus(p.direcao_graus) : null,
        velocidadeTexto: p.velocidade_kmh !== null && typeof p.velocidade_kmh !== 'undefined' && Number.isFinite(p.velocidade_kmh) ? formatarVelocidade(p.velocidade_kmh) : null,
    };
}

export default class NexusP4208OperacaoAoVivoComponent extends Component {
    @tracked papel = 'viewer';
    @tracked ctx = null;
    @tracked aba = 'ao-vivo';

    @tracked carregandoInicial = true;
    @tracked carregandoLista = false;
    @tracked desativado = false;
    @tracked erroLista = null;
    @tracked erroFiltro = null;
    @tracked erroPolling = null;
    @tracked erroMais = null;
    @tracked carregandoMais = false;

    @tracked itens = [];
    @tracked metaAoVivo = null;
    @tracked motoristasMap = {};
    @tracked autoAtualizar = true;
    @tracked atualizandoAgora = false;
    @tracked visaoMovel = 'lista';

    @tracked statusFiltro = 'todos';
    @tracked motoristaFiltro = '';
    @tracked periodoFiltro = '15m';
    @tracked desdeCustom = '';
    @tracked ateCustom = '';

    @tracked dialogHost = null;
    _dialogHost = null;
    _timer = null;
    _onVisibility = null;
    _tokenLista = 0;
    _tokenLinks = 0;
    _tokenAuditoria = 0;
    _tokenPosicoes = 0;
    _baseAtual = {};
    _gatilho = null;

    @tracked posicoesAberto = false;
    @tracked posicoesPedidoNumero = '';
    @tracked posicoesCarregando = false;
    @tracked posicoesErro = null;
    @tracked posicoes404 = false;
    @tracked posicoes = [];
    @tracked posicoesMeta = null;
    @tracked posicoesMaisCarregando = false;
    @tracked posicoesErroMais = null;

    @tracked links = [];
    @tracked linksMeta = null;
    @tracked linksCarregando = false;
    @tracked linksCarregada = false;
    @tracked linksErro = null;
    @tracked linksStatusFiltro = 'todos';
    @tracked linksPedidoFiltro = '';
    @tracked linksMaisCarregando = false;
    @tracked linksErroMais = null;
    @tracked linkSucesso = null;
    _linksBase = { status: 'todos', pedido: '' };

    @tracked dialogoCriarAberto = false;
    @tracked criarPedidoNumero = '';
    @tracked validadeLink = 1440;
    @tracked exigirPinLink = false;
    @tracked pinLink = '';
    @tracked criandoLink = false;
    @tracked erroCriar = null;
    @tracked errosCampoLink = {};
    @tracked linkCriado = null;
    @tracked linkCopiado = false;
    @tracked copiarErro = null;
    _recarregarAoFecharCriacao = false;

    @tracked dialogoRevogarAberto = false;
    @tracked linkParaRevogar = null;
    @tracked revogando = false;
    @tracked erroRevogar = null;

    @tracked auditoriaLimite = '50';
    @tracked auditoriaItens = [];
    @tracked auditoriaTotal = 0;
    @tracked auditoriaCursor = null;
    @tracked auditoriaCarregando = false;
    @tracked auditoriaCarregada = false;
    @tracked auditoriaErro = null;
    @tracked erroLimite = null;
    @tracked auditoriaMaisCarregando = false;
    @tracked auditoriaErroMais = null;
    _auditoriaLimiteUsado = 50;

    constructor() {
        super(...arguments);
        this._iniciar();
    }

    get podeGerir() {
        return this.papel === 'manager';
    }

    get notaLeitura() {
        return MENSAGENS.notaLeitura;
    }

    get textoRegistroSomenteLeitura() {
        return MENSAGENS.registroSomenteLeitura;
    }

    get statusOpcoes() {
        return STATUS_AO_VIVO;
    }

    get periodos() {
        return PERIODOS_AO_VIVO;
    }

    get validadesLink() {
        return VALIDADES_LINK;
    }

    get motoristasOpcoes() {
        const mapa = this.motoristasMap ?? {};
        return Object.entries(mapa)
            .map(([uuid, nome]) => ({ valor: uuid, rotulo: nome }))
            .sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
    }

    get temFiltroAtivo() {
        if (this.statusFiltro !== 'todos') return true;
        if (this.motoristaFiltro) return true;
        if (this.periodoFiltro !== '15m') return true;
        return false;
    }

    get temFiltroLinks() {
        return this.linksStatusFiltro !== 'todos' || Boolean(String(this.linksPedidoFiltro ?? '').trim());
    }

    get atualizadoAs() {
        return formatarHoraP4208(this.metaAoVivo?.gerado_em);
    }

    get itensView() {
        return (this.itens ?? []).map(comporItemAoVivo);
    }

    get posicoesView() {
        return (this.posicoes ?? []).map(comporPosicao);
    }

    get posicoesSemMais() {
        return !this.posicoesMeta?.proximo_cursor;
    }

    get linksView() {
        return (this.links ?? []).map((item) => {
            const ultima = item.ultima_consulta_em ? `Última consulta em ${formatarDataHoraP4208(item.ultima_consulta_em)}` : item.consultas === 0 ? 'Nunca consultado' : '';
            return {
                ...item,
                statusRotulo: rotuloStatusLink(item.status),
                criadoTexto: formatarDataHoraP4208(item.criado_em),
                expiraTexto: formatarDataHoraP4208(item.expira_em),
                pinTexto: item.exigir_pin ? 'Exige PIN' : 'Sem PIN',
                comprovantesTexto: item.expor_provas ? 'Sim' : 'Não',
                consultasTexto: formatarInteiro(item.consultas),
                ultimaConsultaTexto: ultima,
                podeRevogar: item.status === 'ativo' && this.podeGerir,
            };
        });
    }

    get auditoriaView() {
        return (this.auditoriaItens ?? []).map((item) => ({
            id: item.id,
            acao: rotuloAcaoAuditoriaRastreio(item.acao),
            quando: formatarDataHoraP4208(item.criado_em),
            ator: rotuloAtorAuditoriaRastreio(item.ator_tipo),
            detalhes: detalhesAuditoriaHumanos(item.detalhes_redigidos),
        }));
    }

    get auditoriaResumo() {
        const total = Number(this.auditoriaTotal) || 0;
        const mostrados = (this.auditoriaItens ?? []).length;
        if (!total) return '';
        if (mostrados < total) return `Mostrando ${mostrados} de ${total} registros`;
        return total === 1 ? '1 registro' : `${total} registros`;
    }

    get auditoriaVazia() {
        return this.auditoriaCarregada && !this.auditoriaCarregando && !this.auditoriaErro && (this.auditoriaItens ?? []).length === 0;
    }

    get linksVazia() {
        return this.linksCarregada && !this.linksCarregando && !this.linksErro && (this.links ?? []).length === 0;
    }

    get pinDescritoPor() {
        return this.errosCampoLink?.pin ? 'nexus-p42-08-pin-dica nexus-p42-08-pin-erro' : 'nexus-p42-08-pin-dica';
    }

    get linkCopiaAriaDescribedBy() {
        return 'nexus-p42-08-link-criado-desc';
    }

    get erroListaPodeTentar() {
        const status = this.erroLista?.status;
        return Boolean(this.erroLista) && status !== 401 && status !== 403;
    }

    get erroLinksPodeTentar() {
        const status = this.linksErro?.status;
        return Boolean(this.linksErro) && status !== 401 && status !== 403;
    }

    get erroAuditoriaPodeTentar() {
        const status = this.auditoriaErro?.status;
        return Boolean(this.auditoriaErro) && status !== 401 && status !== 403;
    }

    get posicoesPodeTentar() {
        const status = this.posicoesErro?.status;
        return Boolean(this.posicoesErro) && status !== 401 && status !== 403;
    }

    get posicoesVazia() {
        return this.posicoesAberto && !this.posicoesCarregando && !this.posicoesErro && !this.posicoes404 && (this.posicoes ?? []).length === 0 && Boolean(this.posicoesMeta);
    }

    get linksSemResultado() {
        return this.linksVazia && this.temFiltroLinks;
    }

    get linkSucessoMensagem() {
        return this.linkSucesso ?? '';
    }

    /* -- Ciclo de vida ------------------------------------------------------ */

    async _iniciar() {
        this.carregandoInicial = true;
        this.carregandoLista = true;
        try {
            const contexto = await carregarContextoConsole08();
            this.ctx = contexto;
            this.papel = contexto?.papel ?? 'viewer';
        } catch {
            this.ctx = null;
            this.papel = 'viewer';
        }
        await this._carregarAoVivo({ primeiro: true });
        this.carregandoInicial = false;
        this._iniciarTimer();
    }

    @action
    silenciarRascunhoGlobal(event) {
        // O settings-bar global escuta input/change no canvas; nossos campos não
        // são um rascunho de configurações e não podem virar "unsaved".
        event.stopPropagation();
    }

    @action
    prepararDialogHost() {
        if (typeof document === 'undefined') return;
        if (!this._dialogHost || !this._dialogHost.isConnected) {
            const host = document.createElement('div');
            host.className = 'nexus-p42-08-dialog-host';
            host.setAttribute('data-test-p4208-dialog-host', '');
            document.body.appendChild(host);
            this._dialogHost = host;
        }
        this.dialogHost = this._dialogHost;
        if (!this._onVisibility) {
            this._onVisibility = () => this._aoMudarVisibilidade();
            document.addEventListener('visibilitychange', this._onVisibility);
        }
    }

    @action
    limparDialogHost() {
        this._pararTimer();
        if (this._onVisibility && typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', this._onVisibility);
        }
        this._onVisibility = null;
        if (this._dialogHost?.parentNode) this._dialogHost.parentNode.removeChild(this._dialogHost);
        this._dialogHost = null;
        this.dialogHost = null;
    }

    _aoMudarVisibilidade() {
        if (typeof document === 'undefined') return;
        if (document.hidden) return;
        if (this.autoAtualizar && this.aba === 'ao-vivo' && !this.desativado && !this.carregandoInicial && !this.carregandoLista && !this.erroLista) {
            this._tickPolling();
            this._iniciarTimer();
        }
    }

    _pararTimer() {
        if (this._timer) {
            clearInterval(this._timer);
            this._timer = null;
        }
    }

    _iniciarTimer() {
        this._pararTimer();
        if (!this.autoAtualizar || this.desativado || this.aba !== 'ao-vivo') return;
        this._timer = setInterval(() => this._tickPolling(), POLLING_MS);
    }

    async _tickPolling() {
        if (typeof document !== 'undefined' && document.hidden) return;
        if (!this.autoAtualizar || this.desativado || this.aba !== 'ao-vivo') return;
        if (this.carregandoInicial || this.carregandoLista || this.carregandoMais) return;
        if (this.dialogoCriarAberto || this.linkCriado || this.dialogoRevogarAberto || this.posicoesAberto) return;
        await this._carregarAoVivo({ silencioso: true });
    }

    /* -- Operação ao vivo --------------------------------------------------- */

    _montarBaseFiltros() {
        const base = { status: this.statusFiltro, motorista: this.motoristaFiltro };
        if (this.periodoFiltro === 'custom') {
            const desde = isoDeDataLocal(this.desdeCustom);
            const ate = isoDeDataLocal(this.ateCustom);
            base.desde = desde;
            base.ate = ate;
            return { base, erro: !desde || !ate ? 'Informe as datas inicial e final.' : null };
        }
        const periodo = PERIODOS_AO_VIVO.find((p) => p.chave === this.periodoFiltro);
        if (periodo && periodo.segundos && periodo.segundos !== 900) {
            const ate = new Date();
            const desde = new Date(ate.getTime() - periodo.segundos * 1000);
            base.desde = desde.toISOString();
            base.ate = ate.toISOString();
        }
        return { base, erro: null };
    }

    async _carregarAoVivo({ silencioso = false, primeiro = false, cursor = null } = {}) {
        if (primeiro) {
            this.carregandoInicial = true;
            this.carregandoLista = true;
        } else if (cursor) {
            this.carregandoMais = true;
        } else if (!silencioso) {
            this.carregandoLista = true;
        }
        if (!silencioso) {
            this.erroLista = null;
            this.erroFiltro = null;
            this.erroMais = null;
        }
        const { base, erro } = this._montarBaseFiltros();
        if (erro) {
            this.carregandoLista = false;
            this.carregandoInicial = false;
            this.carregandoMais = false;
            this.erroFiltro = erro;
            return;
        }
        if (!cursor) this._baseAtual = base;
        const token = ++this._tokenLista;
        try {
            const res = await carregarAoVivo({ ...base, limite: cursor ? undefined : undefined, cursor: cursor || null }, this.ctx);
            if (token !== this._tokenLista || this.isDestroyed || this.isDestroying) return;
            if (cursor) {
                const chaves = new Set(this.itens.map((i) => i.chave));
                const novos = res.itens.filter((i) => !chaves.has(i.chave));
                this.itens = [...this.itens, ...novos];
            } else {
                this.itens = res.itens;
                const mapa = { ...(this.motoristasMap ?? {}) };
                for (const item of res.itens) {
                    if (item.motorista.uuid) mapa[item.motorista.uuid] = item.motorista.nome;
                }
                this.motoristasMap = mapa;
            }
            this.metaAoVivo = res.meta;
            this.erroPolling = null;
            this.desativado = false;
            if (primeiro) this.carregandoInicial = false;
            this.carregandoLista = false;
            this.carregandoMais = false;
            if (!cursor && !this.erroLista) this._iniciarTimer();
        } catch (erroReq) {
            if (token !== this._tokenLista || this.isDestroyed || this.isDestroying) return;
            const e = erroNormalizado(erroReq);
            if (silencioso) {
                this.erroPolling = mensagemErroAoVivo(erroReq, { desde: base.desde, ate: base.ate, origem: 'lista' });
                this.autoAtualizar = false;
                this._pararTimer();
                this.carregandoLista = false;
                return;
            }
            if (cursor) {
                this.carregandoMais = false;
                this.erroMais = mensagemErroAoVivo(erroReq, { desde: base.desde, ate: base.ate, origem: 'lista' });
                return;
            }
            this.carregandoInicial = false;
            this.carregandoLista = false;
            this.carregandoMais = false;
            if (e.status === 404 && e.code === 'modulo_desativado') {
                this.desativado = true;
                this.itens = [];
                this.metaAoVivo = null;
                this.erroLista = null;
                this.erroFiltro = null;
                this.erroPolling = null;
                this._pararTimer();
                return;
            }
            if (e.status === 422) {
                this.itens = [];
                this.metaAoVivo = null;
                this.erroFiltro = mensagemErroAoVivo(erroReq, { desde: base.desde, ate: base.ate, origem: 'lista' });
                return;
            }
            this.erroLista = {
                status: e.status,
                code: e.code,
                mensagem: mensagemErroAoVivo(erroReq, { desde: base.desde, ate: base.ate, origem: 'lista' }),
                detalhe: e.status >= 500 || e.status === 0 ? MENSAGENS.servidor : null,
            };
            this._pararTimer();
        }
    }

    @action
    recarregarLista() {
        this.erroLista = null;
        this._carregarAoVivo({});
    }

    @action
    carregarMaisAoVivo() {
        if (this.carregandoMais || !this.metaAoVivo?.proximo_cursor) return;
        this._carregarAoVivo({ cursor: this.metaAoVivo.proximo_cursor });
    }

    @action
    alternarAutoAtualizar() {
        this.autoAtualizar = !this.autoAtualizar;
        if (this.autoAtualizar) {
            this.erroPolling = null;
            this._iniciarTimer();
        } else {
            this._pararTimer();
        }
    }

    @action
    async atualizarAgora() {
        if (this.atualizandoAgora || this.carregandoLista) return;
        this.atualizandoAgora = true;
        await this._carregarAoVivo({ silencioso: true });
        this.atualizandoAgora = false;
    }

    @action
    alterarStatus(event) {
        this.statusFiltro = event?.target?.value ?? 'todos';
        this._aplicarFiltros();
    }

    @action
    alterarMotorista(event) {
        this.motoristaFiltro = event?.target?.value ?? '';
        this._aplicarFiltros();
    }

    @action
    alterarPeriodo(event) {
        this.periodoFiltro = event?.target?.value ?? '15m';
        if (this.periodoFiltro === 'custom') {
            this.erroFiltro = null;
            return;
        }
        this._aplicarFiltros();
    }

    @action
    atualizarDesde(event) {
        this.desdeCustom = event?.target?.value ?? '';
        this.erroFiltro = null;
    }

    @action
    atualizarAte(event) {
        this.ateCustom = event?.target?.value ?? '';
        this.erroFiltro = null;
    }

    @action
    submeterFiltros(event) {
        event?.preventDefault?.();
        this._aplicarFiltros();
    }

    _aplicarFiltros() {
        this.erroFiltro = null;
        this.erroLista = null;
        this._carregarAoVivo({});
    }

    @action
    limparFiltros() {
        this.statusFiltro = 'todos';
        this.motoristaFiltro = '';
        this.periodoFiltro = '15m';
        this.desdeCustom = '';
        this.ateCustom = '';
        this.visaoMovel = 'lista';
        this._aplicarFiltros();
    }

    @action
    definirVisaoMovel(modo) {
        if (modo !== 'lista' && modo !== 'mapa') return;
        this.visaoMovel = modo;
    }

    /* -- Posições (drawer) -------------------------------------------------- */

    @action
    abrirPosicoes(itemOriginal, event) {
        if (!itemOriginal) return;
        this._gatilho = event?.currentTarget ?? (typeof document !== 'undefined' ? document.activeElement : null);
        this._fecharOutrosModais('posicoes');
        this._tokenPosicoes += 1;
        this.posicoesPedidoNumero = itemOriginal.pedido?.numero ?? '';
        this.posicoesAberto = true;
        this.posicoes = [];
        this.posicoesMeta = null;
        this.posicoesErro = null;
        this.posicoesErroMais = null;
        this.posicoes404 = false;
        this.posicoesCarregando = true;
        this._carregarPosicoes(this._tokenPosicoes, { mais: false });
    }

    async _carregarPosicoes(token, { mais = false } = {}) {
        if (!this.posicoesPedidoNumero || token !== this._tokenPosicoes) return;
        if (mais) this.posicoesMaisCarregando = true;
        else {
            this.posicoesCarregando = true;
            this.posicoesErro = null;
            this.posicoesErroMais = null;
            this.posicoes404 = false;
            this.posicoes = [];
            this.posicoesMeta = null;
        }
        try {
            const cursor = mais ? this.posicoesMeta?.proximo_cursor : null;
            const res = await carregarPosicoes(this.posicoesPedidoNumero, { limite: LIMITE_POSICOES, cursor }, this.ctx);
            if (token !== this._tokenPosicoes || this.isDestroyed || this.isDestroying) return;
            if (mais) this.posicoes = [...this.posicoes, ...res.posicoes];
            else this.posicoes = res.posicoes;
            this.posicoesMeta = res.meta;
        } catch (erro) {
            if (token !== this._tokenPosicoes || this.isDestroyed || this.isDestroying) return;
            const e = erroNormalizado(erro);
            if (e.status === 404 && e.code !== 'modulo_desativado') {
                this.posicoes404 = true;
                this.posicoes = [];
                this.posicoesErro = null;
            } else if (mais) {
                this.posicoesErroMais = mensagemErroAoVivo(erro, { origem: 'posicoes' });
            } else {
                this.posicoesErro = { status: e.status, mensagem: mensagemErroAoVivo(erro, { origem: 'posicoes' }) };
            }
        } finally {
            if (token === this._tokenPosicoes) {
                this.posicoesCarregando = false;
                this.posicoesMaisCarregando = false;
            }
        }
    }

    @action
    carregarMaisPosicoes() {
        if (this.posicoesMaisCarregando || this.posicoesCarregando || !this.posicoesMeta?.proximo_cursor) return;
        this._carregarPosicoes(this._tokenPosicoes, { mais: true });
    }

    @action
    tentarPosicoesNovamente() {
        this.posicoesErro = null;
        this.posicoes404 = false;
        this._tokenPosicoes += 1;
        this._carregarPosicoes(this._tokenPosicoes, { mais: false });
    }

    @action
    fecharPosicoes() {
        this.posicoesAberto = false;
        this._tokenPosicoes += 1;
        const gatilho = this._gatilho;
        this._gatilho = null;
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            if (gatilho && gatilho.isConnected) focarElemento(gatilho);
            else if (typeof document !== 'undefined') focarElemento(document.getElementById('nexus-p42-08-aba-ao-vivo'));
        });
    }

    /* -- Links públicos ----------------------------------------------------- */

    @action
    selecionarAba(aba) {
        if (!ABAS.includes(aba)) return;
        this.aba = aba;
        if (aba === 'links' && !this.linksCarregada && !this.linksCarregando) this._carregarLinks({});
        if (aba === 'auditoria' && !this.auditoriaCarregada && !this.auditoriaCarregando) this.carregarAuditoriaAtual();
        if (aba === 'ao-vivo') {
            if (this.autoAtualizar) this._iniciarTimer();
        } else {
            this._pararTimer();
        }
    }

    @action
    tratarTecladoAbas(event) {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' && event.key !== 'Home' && event.key !== 'End') return;
        event.preventDefault();
        let i = ABAS.indexOf(this.aba);
        if (event.key === 'ArrowRight') i = (i + 1) % ABAS.length;
        else if (event.key === 'ArrowLeft') i = (i - 1 + ABAS.length) % ABAS.length;
        else if (event.key === 'Home') i = 0;
        else i = ABAS.length - 1;
        const alvo = ABAS[i];
        this.selecionarAba(alvo);
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            const el = typeof document !== 'undefined' ? document.getElementById(`nexus-p42-08-aba-${alvo}`) : null;
            focarElemento(el);
        });
    }

    @action
    abrirLinksDoPedido(itemOriginal) {
        if (!itemOriginal) return;
        this.linksPedidoFiltro = itemOriginal.pedido?.numero ?? '';
        this.linksStatusFiltro = 'todos';
        this.linksCarregada = false;
        this.aba = 'links';
        this._pararTimer();
        this._carregarLinks({});
    }

    _linksBaseAtual() {
        return { status: this.linksStatusFiltro, pedido: String(this.linksPedidoFiltro ?? '').trim() };
    }

    async _carregarLinks({ mais = false } = {}) {
        const base = mais ? this._linksBase || this._linksBaseAtual() : this._linksBaseAtual();
        if (!mais) {
            this._linksBase = base;
            this.linksCarregando = true;
            this.linksErro = null;
            this.linksErroMais = null;
            this.links = [];
            this.linksMeta = null;
        } else {
            this.linksMaisCarregando = true;
            this.linksErroMais = null;
        }
        const token = ++this._tokenLinks;
        try {
            const res = await carregarLinks({ status: base.status, pedido: base.pedido, limite: LIMITE_LINKS, cursor: mais ? this.linksMeta?.proximo_cursor : null }, this.ctx);
            if (token !== this._tokenLinks || this.isDestroyed || this.isDestroying) return;
            this.links = mais ? [...this.links, ...res.itens] : res.itens;
            this.linksMeta = res.meta;
            this.linksCarregada = true;
        } catch (erro) {
            if (token !== this._tokenLinks || this.isDestroyed || this.isDestroying) return;
            const e = erroNormalizado(erro);
            if (mais) this.linksErroMais = mensagemErroLinks(erro);
            else {
                this.linksErro = { status: e.status, mensagem: mensagemErroLinks(erro) };
                this.linksCarregada = false;
            }
        } finally {
            if (token === this._tokenLinks) {
                this.linksCarregando = false;
                this.linksMaisCarregando = false;
            }
        }
    }

    @action
    alterarLinksStatus(event) {
        this.linksStatusFiltro = event?.target?.value ?? 'todos';
    }

    @action
    atualizarLinksPedido(event) {
        this.linksPedidoFiltro = event?.target?.value ?? '';
    }

    @action
    submeterFiltroLinks(event) {
        event?.preventDefault?.();
        this.linkSucesso = null;
        this._carregarLinks({});
    }

    @action
    limparFiltrosLinks() {
        this.linksStatusFiltro = 'todos';
        this.linksPedidoFiltro = '';
        this.linkSucesso = null;
        this._carregarLinks({});
    }

    @action
    recarregarLinks() {
        this.linksErro = null;
        this._carregarLinks({});
    }

    @action
    carregarMaisLinks() {
        if (this.linksMaisCarregando || this.linksCarregando || !this.linksMeta?.proximo_cursor) return;
        this._carregarLinks({ mais: true });
    }

    /* -- Criar link --------------------------------------------------------- */

    _fecharOutrosModais(exceto = null) {
        if (exceto !== 'posicoes' && this.posicoesAberto) this.posicoesAberto = false;
        if (exceto !== 'criar' && this.dialogoCriarAberto) this.dialogoCriarAberto = false;
        if (exceto !== 'criado' && this.linkCriado) this.linkCriado = null;
        if (exceto !== 'revogar' && this.dialogoRevogarAberto) this.dialogoRevogarAberto = false;
    }

    @action
    abrirCriarLink(itemOriginal, event) {
        if (!itemOriginal || !this.podeGerir) return;
        this._gatilho = event?.currentTarget ?? (typeof document !== 'undefined' ? document.activeElement : null);
        this._fecharOutrosModais('criar');
        this.criarPedidoNumero = itemOriginal.pedido?.numero ?? '';
        this.validadeLink = 1440;
        this.exigirPinLink = false;
        this.pinLink = '';
        this.erroCriar = null;
        this.errosCampoLink = {};
        this.criandoLink = false;
        this._recarregarAoFecharCriacao = false;
        this.dialogoCriarAberto = true;
    }

    @action
    fecharCriarLink() {
        if (this.criandoLink) return;
        const recarregar = this._recarregarAoFecharCriacao;
        this._recarregarAoFecharCriacao = false;
        this.dialogoCriarAberto = false;
        this.criarPedidoNumero = '';
        this.pinLink = '';
        this.errosCampoLink = {};
        this.erroCriar = null;
        const gatilho = this._gatilho;
        this._gatilho = null;
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            if (gatilho && gatilho.isConnected) focarElemento(gatilho);
            else if (typeof document !== 'undefined') focarElemento(document.getElementById('nexus-p42-08-aba-ao-vivo'));
        });
        if (recarregar && this.aba === 'ao-vivo') this._carregarAoVivo({ silencioso: true });
    }

    @action
    atualizarValidadeLink(event) {
        this.validadeLink = Number(event?.target?.value) || 1440;
        if (this.errosCampoLink?.validade_minutos) {
            this.errosCampoLink = semChave(this.errosCampoLink, 'validade_minutos');
        }
        this.erroCriar = null;
    }

    @action
    alternarExigirPinLink() {
        this.exigirPinLink = !this.exigirPinLink;
        if (!this.exigirPinLink) {
            this.pinLink = '';
            this.errosCampoLink = semChave(this.errosCampoLink, 'pin');
        }
        this.erroCriar = null;
    }

    @action
    atualizarPinLink(event) {
        const limpo = String(event?.target?.value ?? '')
            .replace(/\D/g, '')
            .slice(0, 6);
        this.pinLink = limpo;
        if (this.errosCampoLink?.pin) {
            this.errosCampoLink = semChave(this.errosCampoLink, 'pin');
        }
        this.erroCriar = null;
        if (event?.target && event.target.value !== limpo) event.target.value = limpo;
    }

    @action
    async submeterCriarLink(event) {
        event?.preventDefault?.();
        if (this.criandoLink) return;
        this.erroCriar = null;
        const erros = {};
        if (this.exigirPinLink && !/^\d{6}$/.test(String(this.pinLink ?? ''))) {
            erros.pin = 'O PIN deve ter exatamente 6 dígitos.';
        }
        if (Object.keys(erros).length > 0) {
            this.errosCampoLink = erros;
            next(() => {
                if (typeof document === 'undefined') return;
                const campo = erros.pin ? document.getElementById('nexus-p42-08-pin') : document.getElementById('nexus-p42-08-validade');
                focarElemento(campo);
            });
            return;
        }
        this.errosCampoLink = {};
        this.criandoLink = true;
        try {
            const criado = await criarLinkRastreio(
                this.criarPedidoNumero,
                {
                    validade_minutos: Number(this.validadeLink),
                    exigir_pin: this.exigirPinLink,
                    pin: this.pinLink,
                    expor_provas: false,
                },
                this.ctx
            );
            this.criandoLink = false;
            this.dialogoCriarAberto = false;
            this.criarPedidoNumero = '';
            this.pinLink = '';
            this.errosCampoLink = {};
            this.linkCopiado = false;
            this.copiarErro = null;
            this.linkCriado = criado;
            this.linksCarregada = false;
        } catch (erro) {
            this.criandoLink = false;
            const e = erroNormalizado(erro);
            const campos = errosCampoLink(e.erros);
            this.errosCampoLink = campos;
            this.erroCriar = {
                status: e.status,
                code: e.code,
                mensagem: mensagemErroCriarLink(erro),
                conflito: e.status === 409,
            };
            if (e.code === 'pedido_fora_de_rota') this._recarregarAoFecharCriacao = true;
            if (Object.keys(campos).length > 0) {
                next(() => {
                    if (typeof document === 'undefined') return;
                    const campo = campos.pin ? document.getElementById('nexus-p42-08-pin') : document.getElementById('nexus-p42-08-validade');
                    focarElemento(campo);
                });
            }
        }
    }

    @action
    async copiarLink() {
        const url = this.linkCriado?.url ?? '';
        if (!url) return;
        this.copiarErro = null;
        let copiou = false;
        try {
            if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(url);
                copiou = true;
            }
        } catch {
            copiou = false;
        }
        if (!copiou && typeof document !== 'undefined') {
            try {
                const campo = document.getElementById('nexus-p42-08-link-url');
                if (campo) {
                    campo.focus();
                    campo.select();
                    copiou = document.execCommand('copy');
                }
            } catch {
                copiou = false;
            }
        }
        if (copiou) this.linkCopiado = true;
        else this.copiarErro = 'Não foi possível copiar o link. Selecione o link e copie manualmente.';
    }

    @action
    concluirLinkCriado() {
        this.linkCriado = null;
        this.linkCopiado = false;
        this.copiarErro = null;
        this.linksCarregada = false;
        const gatilho = this._gatilho;
        this._gatilho = null;
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            if (gatilho && gatilho.isConnected) focarElemento(gatilho);
            else if (typeof document !== 'undefined') focarElemento(document.getElementById('nexus-p42-08-aba-ao-vivo'));
        });
    }

    /* -- Revogar link ------------------------------------------------------- */

    @action
    abrirRevogar(item, event) {
        if (!item || !this.podeGerir) return;
        this._gatilho = event?.currentTarget ?? (typeof document !== 'undefined' ? document.activeElement : null);
        this._fecharOutrosModais('revogar');
        this.linkParaRevogar = { id: item.id, numero: item.numero };
        this.erroRevogar = null;
        this.revogando = false;
        this.linkSucesso = null;
        this.dialogoRevogarAberto = true;
    }

    @action
    fecharRevogar() {
        if (this.revogando) return;
        this.dialogoRevogarAberto = false;
        this.linkParaRevogar = null;
        this.erroRevogar = null;
        const gatilho = this._gatilho;
        this._gatilho = null;
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            if (gatilho && gatilho.isConnected) focarElemento(gatilho);
            else if (typeof document !== 'undefined') focarElemento(document.getElementById('nexus-p42-08-aba-links'));
        });
    }

    @action
    async confirmarRevogar() {
        if (this.revogando || !this.linkParaRevogar?.id) return;
        this.revogando = true;
        this.erroRevogar = null;
        try {
            await revogarLinkRastreio(this.linkParaRevogar.id, this.ctx);
            this.revogando = false;
            this.dialogoRevogarAberto = false;
            this.linkParaRevogar = null;
            this.linkSucesso = 'Link revogado.';
            this.linksCarregada = false;
            await this._carregarLinks({});
            next(() => {
                if (this.isDestroyed || this.isDestroying) return;
                if (typeof document !== 'undefined') {
                    const sucesso = document.querySelector('[data-test-p4208-links-sucesso]');
                    if (sucesso) focarElemento(sucesso);
                    else focarElemento(document.getElementById('nexus-p42-08-aba-links'));
                }
            });
        } catch (erro) {
            this.revogando = false;
            const e = erroNormalizado(erro);
            this.erroRevogar = {
                status: e.status,
                mensagem: mensagemErroRevogarLink(erro),
                recarregar: e.status === 404,
            };
        }
    }

    @action
    recarregarLinksApos404() {
        if (this.revogando) return;
        this.dialogoRevogarAberto = false;
        this.linkParaRevogar = null;
        this.erroRevogar = null;
        this.linksCarregada = false;
        this._carregarLinks({});
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            if (typeof document !== 'undefined') focarElemento(document.getElementById('nexus-p42-08-aba-links'));
        });
    }

    /* -- Auditoria ---------------------------------------------------------- */

    @action
    atualizarLimiteAuditoria(event) {
        this.auditoriaLimite = event?.target?.value ?? '';
        this.erroLimite = null;
    }

    @action
    async carregarAuditoriaAtual(event) {
        event?.preventDefault?.();
        const bruto = String(this.auditoriaLimite ?? '').trim();
        if (!/^\d+$/.test(bruto) || Number(bruto) < LIMITE_AUDITORIA_MIN || Number(bruto) > LIMITE_AUDITORIA_MAX) {
            this.erroLimite = `Informe um número inteiro entre ${LIMITE_AUDITORIA_MIN} e ${LIMITE_AUDITORIA_MAX}.`;
            return;
        }
        this.erroLimite = null;
        this._auditoriaLimiteUsado = Number(bruto);
        await this._carregarAuditoria({ mais: false });
    }

    async _carregarAuditoria({ mais = false } = {}) {
        if (!mais) {
            this.auditoriaCarregando = true;
            this.auditoriaErro = null;
            this.auditoriaErroMais = null;
            this.auditoriaItens = [];
            this.auditoriaCursor = null;
        } else {
            this.auditoriaMaisCarregando = true;
            this.auditoriaErroMais = null;
        }
        const token = ++this._tokenAuditoria;
        try {
            const res = await carregarAuditoriaRastreio({ limite: this._auditoriaLimiteUsado || 50, cursor: mais ? this.auditoriaCursor : null }, this.ctx);
            if (token !== this._tokenAuditoria || this.isDestroyed || this.isDestroying) return;
            this.auditoriaItens = mais ? [...this.auditoriaItens, ...res.itens] : res.itens;
            this.auditoriaTotal = res.total;
            this.auditoriaCursor = res.proximo_cursor;
            this.auditoriaCarregada = true;
        } catch (erro) {
            if (token !== this._tokenAuditoria || this.isDestroyed || this.isDestroying) return;
            const e = erroNormalizado(erro);
            if (mais) this.auditoriaErroMais = mensagemErroAuditoriaRastreio(erro);
            else {
                this.auditoriaErro = { status: e.status, mensagem: mensagemErroAuditoriaRastreio(erro) };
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
        if (this.auditoriaMaisCarregando || this.auditoriaCarregando || !this.auditoriaCursor) return;
        this._carregarAuditoria({ mais: true });
    }

    @action
    tentarAuditoriaNovamente() {
        this.auditoriaErro = null;
        this.carregarAuditoriaAtual();
    }

    /* -- Diálogos (portal no body) ------------------------------------------ */

    @action
    focarModal() {
        focarInicialNoModal();
    }

    @action
    tratarTecladoModal(event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            if (this.posicoesAberto) {
                this.fecharPosicoes();
                return;
            }
            if (this.linkCriado) {
                this.concluirLinkCriado();
                return;
            }
            if (this.dialogoCriarAberto) {
                this.fecharCriarLink();
                return;
            }
            if (this.dialogoRevogarAberto) {
                this.fecharRevogar();
                return;
            }
            return;
        }
        prenderFocoNoModal(event);
    }
}

export { P4208_BFF_BASE };
