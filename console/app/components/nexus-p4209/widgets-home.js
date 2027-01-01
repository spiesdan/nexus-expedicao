/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 UI — indicadores da página inicial). */
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { action } from '@ember/object';
import { entradasMapa, formatarDataCurta, formatarDataHoraP4209, formatarNumeroP4209, recarregarBlocoRelatorio } from '../../utils/nexus-p42-09';

/**
 * Indicadores sob demanda da página inicial (`widgets-home`). Quando o módulo
 * está desligado (404 modulo_desativado) o bloco some inteiro, sem erro e sem
 * quebrar o restante da Início. Não há bloco "por motivo" em widgets-home.
 */
export default class NexusP4209WidgetsHomeComponent extends Component {
    @tracked estado = 'carregando';
    @tracked dados = null;
    @tracked erro = null;

    constructor() {
        super(...arguments);
        this.carregar();
    }

    @action
    async carregar() {
        this.estado = 'carregando';
        this.erro = null;
        const res = await recarregarBlocoRelatorio('widgets-home', { ctx: null });
        if (res.estado === 'desativado') {
            this.estado = 'ausente';
            this.dados = null;
            return;
        }
        if (res.estado === 'erro') {
            this.estado = 'erro';
            this.erro = res.erro?.message ?? 'Não foi possível carregar os indicadores.';
            return;
        }
        this.dados = res.dados;
        this.estado = 'ok';
    }

    get widgets() {
        return this.dados?.widgets ?? null;
    }

    get vazio() {
        const w = this.widgets;
        if (!w) return false;
        return (Number(w.pedidos_no_periodo) || 0) === 0 && (Number(w.tentativas_no_periodo) || 0) === 0;
    }

    get periodo() {
        const p = this.dados?.periodo;
        if (!p) return '';
        return `${formatarDataCurta(p.de)} a ${formatarDataCurta(p.ate)}`;
    }

    get geradoEm() {
        return formatarDataHoraP4209(this.dados?.gerado_em);
    }

    get metricas() {
        const w = this.widgets;
        if (!w) return [];
        return [
            { chave: 'pedidos_no_periodo', rotulo: 'Pedidos no período', valor: formatarNumeroP4209(Number(w.pedidos_no_periodo) || 0) },
            { chave: 'pedidos_em_aberto', rotulo: 'Pedidos em aberto', valor: formatarNumeroP4209(Number(w.pedidos_em_aberto) || 0) },
            { chave: 'tentativas_no_periodo', rotulo: 'Tentativas no período', valor: formatarNumeroP4209(Number(w.tentativas_no_periodo) || 0) },
        ];
    }

    get pedidosStatus() {
        return this.comTotais(this.widgets?.pedidos_por_status, 'pedido');
    }

    get tentativasStatus() {
        return this.comTotais(this.widgets?.tentativas_por_status, 'tentativa');
    }

    get tentativasResultado() {
        return this.comTotais(this.widgets?.tentativas_por_resultado, 'resultado');
    }

    comTotais(mapa, tipo) {
        return entradasMapa(mapa, tipo).map((item) => ({ ...item, totalTexto: formatarNumeroP4209(item.total) }));
    }
}
