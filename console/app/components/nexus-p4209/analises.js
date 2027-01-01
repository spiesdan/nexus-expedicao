/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 UI — Configurações/Análises). */
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { action } from '@ember/object';
import {
    carregarRelatorios,
    entradasMapa,
    erroNormalizado,
    formatarDataCurta,
    formatarDataHoraP4209,
    formatarNumeroP4209,
    recarregarBlocoRelatorio,
    validarPeriodoFormulario,
} from '../../utils/nexus-p42-09';

const BLOCO_INICIAL = () => ({ estado: 'carregando', dados: null, erro: null });

export default class NexusP4209AnalisesComponent extends Component {
    @tracked de = '';
    @tracked ate = '';
    @tracked carregando = true;
    @tracked erroFiltro = null;
    @tracked erroPeriodo = null;
    @tracked moduloDesativado = false;
    @tracked blocos = {
        resumo: BLOCO_INICIAL(),
        tentativas: BLOCO_INICIAL(),
    };

    constructor() {
        super(...arguments);
        this.carregar();
    }

    @action
    silenciarRascunhoGlobal(event) {
        event.stopPropagation();
    }

    @action
    atualizarDe(event) {
        this.de = event?.target?.value ?? '';
        this.erroFiltro = null;
        this.erroPeriodo = null;
    }

    @action
    atualizarAte(event) {
        this.ate = event?.target?.value ?? '';
        this.erroFiltro = null;
        this.erroPeriodo = null;
    }

    @action
    async carregar(event) {
        event?.preventDefault?.();
        const local = validarPeriodoFormulario(this.de, this.ate);
        if (local) {
            this.erroFiltro = local;
            return;
        }
        this.erroFiltro = null;
        this.erroPeriodo = null;
        this.moduloDesativado = false;
        this.carregando = true;
        this.blocos = {
            resumo: BLOCO_INICIAL(),
            tentativas: BLOCO_INICIAL(),
        };
        try {
            const res = await carregarRelatorios({ de: this.de.trim(), ate: this.ate.trim(), ctx: null, incluirWidgets: false });
            this.blocos = { resumo: res.resumo, tentativas: res.tentativas };
            const lista = [res.resumo, res.tentativas];
            if (lista.some((b) => b.estado === 'desativado')) {
                this.moduloDesativado = true;
                return;
            }
            const erros422 = lista.map((b) => (b.estado === 'erro' ? b.erro : null));
            if (erros422.every((e) => e && e.status === 422 && (e.code === 'periodo_invalido' || e.code === 'periodo_muito_longo'))) {
                this.erroPeriodo = erros422[0].message;
            }
        } finally {
            this.carregando = false;
        }
    }

    @action
    limparPeriodo(event) {
        event?.preventDefault?.();
        this.de = '';
        this.ate = '';
        this.erroFiltro = null;
        this.erroPeriodo = null;
        this.carregar();
    }

    @action
    async recarregarBloco(nome) {
        if (!['resumo', 'tentativas'].includes(nome)) return;
        this.blocos = { ...this.blocos, [nome]: BLOCO_INICIAL() };
        this.erroPeriodo = null;
        try {
            const res = await recarregarBlocoRelatorio(nome === 'tentativas' ? 'tentativas-entrega' : 'resumo', {
                de: this.de.trim(),
                ate: this.ate.trim(),
                ctx: null,
            });
            if (res.estado === 'desativado') {
                this.moduloDesativado = true;
                return;
            }
            this.blocos = { ...this.blocos, [nome]: res };
            if (res.estado === 'erro' && res.erro?.status === 422) {
                this.erroPeriodo = res.erro.message;
            }
        } catch (erro) {
            this.blocos = { ...this.blocos, [nome]: { estado: 'erro', dados: null, erro: erroNormalizado(erro) } };
        }
    }

    get blocoResumo() {
        return this.blocos.resumo ?? BLOCO_INICIAL();
    }

    get blocoTentativas() {
        return this.blocos.tentativas ?? BLOCO_INICIAL();
    }

    get resumoDados() {
        return this.blocoResumo.estado === 'ok' ? this.blocoResumo.dados : null;
    }

    get tentativasDados() {
        return this.blocoTentativas.estado === 'ok' ? this.blocoTentativas.dados : null;
    }

    get resumoVazio() {
        const d = this.resumoDados;
        if (!d) return false;
        return (Number(d.pedidos?.total) || 0) === 0 && (Number(d.tentativas_entrega?.total) || 0) === 0;
    }

    get tentativasVazio() {
        const d = this.tentativasDados;
        if (!d) return false;
        return (Number(d.total) || 0) === 0;
    }

    get periodoResumo() {
        return this.textoPeriodo(this.resumoDados?.periodo);
    }

    get periodoTentativas() {
        return this.textoPeriodo(this.tentativasDados?.periodo);
    }

    get periodoExibicao() {
        return this.periodoResumo || this.periodoTentativas;
    }

    textoPeriodo(periodo) {
        if (!periodo) return '';
        return `${formatarDataCurta(periodo.de)} a ${formatarDataCurta(periodo.ate)}`;
    }

    get geradoResumo() {
        return formatarDataHoraP4209(this.resumoDados?.gerado_em);
    }

    get geradoTentativas() {
        return formatarDataHoraP4209(this.tentativasDados?.gerado_em);
    }

    get resumoMetricas() {
        const d = this.resumoDados;
        if (!d) return [];
        return [
            { chave: 'pedidos', rotulo: 'Pedidos no período', valor: formatarNumeroP4209(Number(d.pedidos?.total) || 0) },
            { chave: 'tentativas', rotulo: 'Tentativas de entrega', valor: formatarNumeroP4209(Number(d.tentativas_entrega?.total) || 0) },
        ];
    }

    get resumoPedidosStatus() {
        return this.comTotais(this.resumoDados?.pedidos?.por_status, 'pedido');
    }

    get resumoTentativasStatus() {
        return this.comTotais(this.resumoDados?.tentativas_entrega?.por_status, 'tentativa');
    }

    get resumoTentativasMotivo() {
        return this.comTotais(this.resumoDados?.tentativas_entrega?.por_motivo, 'motivo');
    }

    get resumoTentativasResultado() {
        return this.comTotais(this.resumoDados?.tentativas_entrega?.por_resultado, 'resultado');
    }

    get tentativasStatus() {
        return this.comTotais(this.tentativasDados?.por_status, 'tentativa');
    }

    get tentativasMotivo() {
        return this.comTotais(this.tentativasDados?.por_motivo, 'motivo');
    }

    get tentativasResultado() {
        return this.comTotais(this.tentativasDados?.por_resultado, 'resultado');
    }

    get tentativasTotalTexto() {
        return formatarNumeroP4209(Number(this.tentativasDados?.total) || 0);
    }

    comTotais(mapa, tipo) {
        return entradasMapa(mapa, tipo).map((item) => ({ ...item, totalTexto: formatarNumeroP4209(item.total) }));
    }
}
