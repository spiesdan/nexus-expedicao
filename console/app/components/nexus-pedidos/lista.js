/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (P4.3 Fase 1 — Pedidos comercial no console). */
/**
 * Lista de Pedidos (comercial) — Fase 1 somente leitura.
 *
 * Consome o BFF same-origin `GET /api/v1/expedicao-bff/commercial-orders`.
 * Toda regra (período no fuso, filtro de contato/cidade, limite 200, total
 * exato, nome exibido do contato) vem do servidor. O componente só guarda o
 * estado dos filtros e os estados de tela: carregando / erro com nova
 * tentativa / vazio / lista.
 */
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { action } from '@ember/object';
import { next } from '@ember/runloop';
import {
    ORIGENS_PEDIDO,
    PEDIDOS_LIMITE,
    PEDIDOS_POR_PAGINA,
    STATUS_PEDIDO,
    carregarPedidos,
    erroNormalizado,
    linhaDaLista,
    rotuloOrigem,
    rotuloStatus,
    validarFiltrosPedidos,
} from '../../utils/nexus-pedidos';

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
    return {
        status: '',
        origem: '',
        vendedor: '',
        cidade: '',
        uf: '',
        semCidade: false,
        de: '',
        ate: '',
    };
}

export default class NexusPedidosListaComponent extends Component {
    @tracked status = '';
    @tracked origem = '';
    @tracked vendedor = '';
    @tracked cidade = '';
    @tracked uf = '';
    @tracked semCidade = false;
    @tracked de = '';
    @tracked ate = '';

    @tracked pagina = 1;
    @tracked porPagina = PEDIDOS_POR_PAGINA;
    @tracked limite = PEDIDOS_LIMITE;

    @tracked estado = 'carregando';
    @tracked erro = null;
    @tracked erroFiltro = null;
    @tracked pedidos = [];
    @tracked total = 0;
    @tracked vendedores = [];
    @tracked opcoes = { status: STATUS_PEDIDO, origens: ORIGENS_PEDIDO };

    constructor() {
        super(...arguments);
        this.carregar();
    }

    get filtrosAtuais() {
        return {
            status: this.status,
            origem: this.origem,
            vendedor: this.vendedor,
            cidade: this.cidade,
            uf: this.uf,
            semCidade: this.semCidade,
            de: this.de,
            ate: this.ate,
            pagina: this.pagina,
            porPagina: this.porPagina,
        };
    }

    get pedidosView() {
        return this.pedidos.map(linhaDaLista);
    }

    get statusOpcoes() {
        const lista = Array.isArray(this.opcoes?.status) && this.opcoes.status.length > 0 ? this.opcoes.status : STATUS_PEDIDO;
        return lista.map((valor) => ({ valor, rotulo: rotuloStatus(valor) }));
    }

    get origensOpcoes() {
        const lista = Array.isArray(this.opcoes?.origens) && this.opcoes.origens.length > 0 ? this.opcoes.origens : ORIGENS_PEDIDO;
        return lista.map((valor) => ({ valor, rotulo: rotuloOrigem(valor) }));
    }

    get vendedoresOpcoes() {
        return this.vendedores.map((v) => ({
            valor: v.user_id,
            rotulo: v.nome ? `${v.nome}${v.mercos ? ' (Mercos)' : ''}` : `${v.user_id.slice(0, 8)}${v.mercos ? ' (Mercos)' : ''}`,
        }));
    }

    get limitePaginas() {
        const teto = Math.min(this.total, this.limite || PEDIDOS_LIMITE);
        return Math.max(1, Math.ceil(teto / (this.porPagina || PEDIDOS_POR_PAGINA)));
    }

    get podeAnterior() {
        return this.estado === 'ok' && this.pagina > 1;
    }

    get podeProxima() {
        return this.estado === 'ok' && this.pagina < this.limitePaginas;
    }

    get textoRecorte() {
        const base = `Mostrando ${this.pedidos.length} de ${this.total} pedido${this.total === 1 ? '' : 's'}`;
        if (this.total > (this.limite || PEDIDOS_LIMITE)) {
            return `${base} — limite de ${this.limite || PEDIDOS_LIMITE} por consulta; refine os filtros para ver os demais.`;
        }
        return base;
    }

    get avisoRecorte() {
        return this.total > (this.limite || PEDIDOS_LIMITE);
    }

    get textoPagina() {
        return `Página ${this.pagina} de ${this.limitePaginas}`;
    }

    @action atualizarCampo(campo, event) {
        this[campo] = event?.target?.value ?? '';
        this.erroFiltro = null;
    }

    @action alternarSemCidade(event) {
        this.semCidade = Boolean(event?.target?.checked);
        this.erroFiltro = null;
    }

    @action async filtrar(event) {
        event?.preventDefault?.();
        this.pagina = 1;
        await this.carregar({ focarResultado: true });
    }

    @action async limparFiltros(event) {
        event?.preventDefault?.();
        const vazios = filtrosVazios();
        this.status = vazios.status;
        this.origem = vazios.origem;
        this.vendedor = vazios.vendedor;
        this.cidade = vazios.cidade;
        this.uf = vazios.uf;
        this.semCidade = vazios.semCidade;
        this.de = vazios.de;
        this.ate = vazios.ate;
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
        const erroLocal = validarFiltrosPedidos(filtros);
        if (erroLocal) {
            this.erroFiltro = erroLocal;
            return;
        }
        this.erroFiltro = null;
        this.estado = 'carregando';
        this.erro = null;
        try {
            const res = await carregarPedidos(filtros);
            this.pedidos = res.pedidos;
            this.total = res.total;
            this.pagina = res.pagina;
            this.porPagina = res.porPagina;
            this.limite = res.limite;
            this.vendedores = res.vendedores;
            this.opcoes = res.opcoes;
            this.estado = 'ok';
            if (opcoes.focarResultado) this._focarResultado();
        } catch (erro) {
            this.erro = erroNormalizado(erro);
            this.estado = 'erro';
            this._focarErro();
        }
    }

    // O botão de retry some e Filtrar/Limpar/paginação desabilitam ou somem durante
    // o carregamento: ao concluir, o foco vai para o alerta ou para o resumo/estado
    // vazio em vez de cair no body.
    _focarErro() {
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            focarContainer('[data-test-pedidos-erro]');
        });
    }

    _focarResultado() {
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            if (!focarContainer('[data-test-pedidos-vazio]')) focarContainer('[data-test-pedidos-total]');
        });
    }
}
