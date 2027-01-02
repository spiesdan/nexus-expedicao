/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (Cargas F1 leitura — lista no console). */
/**
 * Lista de Cargas — F1 somente leitura.
 *
 * Consome `GET /api/v1/expedicao-bff/cargas` (contrato `cargas-f1-v1`). Filtros,
 * período, teto de 200, total exato e ordenação vêm do servidor; aqui só
 * validamos forma, montamos a query em allowlist e cuidamos dos estados
 * carregando / erro com retry / indisponível (404 do BFF) / vazio / lista.
 */
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { action } from '@ember/object';
import { next } from '@ember/runloop';
import {
    AVISO_RECORTE_CARGAS,
    CARGAS_LIMITE,
    CARGAS_POR_PAGINA,
    STATUS_DA_CARGA,
    carregarCargas,
    erroNormalizado,
    linhaDaListaCarga,
    rotuloStatusCarga,
    validarFiltrosCargas,
} from '../../utils/nexus-cargas';

function focarElemento(el) {
    if (!el || typeof el.focus !== 'function') return;
    try {
        if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } catch {
        // rolagem pode falhar em ambiente sem layout
    }
    el.focus();
}

function focarContainer(seletor) {
    if (typeof document === 'undefined') return null;
    const el = document.querySelector(seletor);
    if (!el) return null;
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    focarElemento(el);
    return el;
}

function filtrosVazios() {
    return { status: '', de: '', ate: '', busca: '' };
}

export default class NexusCargasListaComponent extends Component {
    @tracked status = '';
    @tracked de = '';
    @tracked ate = '';
    @tracked busca = '';

    @tracked pagina = 1;
    @tracked porPagina = CARGAS_POR_PAGINA;
    @tracked limite = CARGAS_LIMITE;

    @tracked estado = 'carregando';
    @tracked erro = null;
    @tracked erroFiltro = null;
    @tracked cargas = [];
    @tracked total = 0;
    @tracked opcoes = { status: STATUS_DA_CARGA };

    constructor() {
        super(...arguments);
        this.carregar();
    }

    get filtrosAtuais() {
        return {
            status: this.status,
            de: this.de,
            ate: this.ate,
            busca: this.busca,
            pagina: this.pagina,
            porPagina: this.porPagina,
        };
    }

    get cargasView() {
        return this.cargas.map(linhaDaListaCarga);
    }

    get statusOpcoes() {
        const lista = Array.isArray(this.opcoes?.status) && this.opcoes.status.length > 0 ? this.opcoes.status : STATUS_DA_CARGA;
        return lista.map((valor) => ({ valor, rotulo: rotuloStatusCarga(valor) }));
    }

    get temFiltroAtivo() {
        return this.status !== '' || this.de !== '' || this.ate !== '' || this.busca.trim() !== '';
    }

    get limitePaginas() {
        const teto = Math.min(this.total, this.limite || CARGAS_LIMITE);
        return Math.max(1, Math.ceil(teto / (this.porPagina || CARGAS_POR_PAGINA)));
    }

    get podeAnterior() {
        return this.estado === 'ok' && this.pagina > 1;
    }

    get podeProxima() {
        return this.estado === 'ok' && this.pagina < this.limitePaginas;
    }

    get textoRecorte() {
        return `Mostrando ${this.cargas.length} de ${this.total} carga${this.total === 1 ? '' : 's'}`;
    }

    get avisoRecorte() {
        return this.total > (this.limite || CARGAS_LIMITE);
    }

    get textoAvisoRecorte() {
        return AVISO_RECORTE_CARGAS;
    }

    get textoPagina() {
        return `Página ${this.pagina} de ${this.limitePaginas}`;
    }

    get indisponivel() {
        return this.estado === 'erro' && this.erro?.status === 404;
    }

    @action atualizarCampo(campo, event) {
        this[campo] = event?.target?.value ?? '';
        this.erroFiltro = null;
    }

    @action async filtrar(event) {
        event?.preventDefault?.();
        // Valida antes de zerar a página: filtro inválido preserva a lista/paginação atuais.
        const erroLocal = validarFiltrosCargas(this.filtrosAtuais);
        if (erroLocal) {
            this.erroFiltro = erroLocal;
            return;
        }
        this.pagina = 1;
        await this.carregar({ focarResultado: true });
    }

    @action async limparFiltros(event) {
        event?.preventDefault?.();
        const vazios = filtrosVazios();
        this.status = vazios.status;
        this.de = vazios.de;
        this.ate = vazios.ate;
        this.busca = vazios.busca;
        this.pagina = 1;
        this.erroFiltro = null;
        await this.carregar({ focarResultado: true });
    }

    @action async paginaAnterior(event) {
        event?.preventDefault?.();
        if (!this.podeAnterior) return;
        this.pagina -= 1;
        await this.carregar({ focarResultado: true });
    }

    @action async proximaPagina(event) {
        event?.preventDefault?.();
        if (!this.podeProxima) return;
        this.pagina += 1;
        await this.carregar({ focarResultado: true });
    }

    @action async tentarNovamente(event) {
        event?.preventDefault?.();
        await this.carregar({ focarResultado: true });
    }

    async carregar(opcoes = {}) {
        const filtros = this.filtrosAtuais;
        const erroLocal = validarFiltrosCargas(filtros);
        if (erroLocal) {
            this.erroFiltro = erroLocal;
            return;
        }
        this.erroFiltro = null;
        const estadoAnterior = this.estado;
        this.estado = 'carregando';
        this.erro = null;
        try {
            const res = await carregarCargas(filtros);
            if (this.isDestroyed || this.isDestroying) return;
            this.cargas = res.cargas;
            this.total = res.total;
            this.pagina = res.pagina;
            this.porPagina = res.porPagina;
            this.limite = res.limite;
            this.opcoes = res.opcoes;
            this.estado = 'ok';
            if (opcoes.focarResultado) this._focarResultado();
        } catch (erro) {
            if (this.isDestroyed || this.isDestroying) return;
            const normalizado = erroNormalizado(erro);
            // 422 do servidor (validação) vira erro inline preservando a lista atual.
            if (normalizado.status === 422 || normalizado.code === 'validacao' || normalizado.code === 'invalid_request') {
                this.erroFiltro = normalizado.message;
                this.estado = estadoAnterior === 'ok' ? 'ok' : estadoAnterior === 'erro' ? 'erro' : 'ok';
                if (this.estado === 'erro') this._focarErro();
                return;
            }
            this.erro = normalizado;
            this.estado = 'erro';
            this._focarErro();
        }
    }

    _focarErro() {
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            if (!focarContainer('[data-test-cargas-erro]')) focarContainer('[data-test-cargas-indisponivel]');
        });
    }

    _focarResultado() {
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            if (!focarContainer('[data-test-cargas-vazio]')) focarContainer('[data-test-cargas-total]');
        });
    }
}
