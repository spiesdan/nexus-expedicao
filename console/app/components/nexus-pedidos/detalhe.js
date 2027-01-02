/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (P4.3 Fase 1 — Pedidos comercial no console). */
/**
 * Detalhe do Pedido (comercial) — Fase 1 somente leitura.
 *
 * Consome `GET /api/v1/expedicao-bff/commercial-orders/{id}`. Itens, totais,
 * nome exibido do contato e endereço vêm do servidor (o console não recalcula
 * subtotal/total). Estados: carregando / não encontrado / erro com nova
 * tentativa / ok.
 */
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { action } from '@ember/object';
import { next } from '@ember/runloop';
import {
    carregarPedido,
    enderecoDoContato,
    erroNormalizado,
    formatarDataHora,
    formatarMoedaCents,
    itemDaLista,
    nomeDoCliente,
    numeroDoPedido,
    rotuloOrigem,
    rotuloStatus,
    rotuloVendedor,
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

function nomeDoContato(contato) {
    if (!contato || typeof contato !== 'object') return '';
    const candidatos = [contato.fantasia, contato.display_name, contato.name];
    for (const bruto of candidatos) {
        const valor = typeof bruto === 'string' ? bruto.trim() : '';
        if (valor !== '') return valor;
    }
    return '';
}

export default class NexusPedidosDetalheComponent extends Component {
    @tracked estado = 'carregando';
    @tracked erro = null;
    @tracked pedido = null;
    @tracked itens = [];
    @tracked contato = null;
    @tracked totais = null;

    constructor() {
        super(...arguments);
        this.carregar();
    }

    get naoEncontrado() {
        return this.estado === 'erro' && this.erro?.status === 404;
    }

    get pedidoView() {
        const p = this.pedido ?? {};
        return {
            numero: numeroDoPedido(p),
            cliente: nomeDoCliente(p),
            statusRotulo: rotuloStatus(p.status),
            origemRotulo: rotuloOrigem(p.origem),
            vendedor: rotuloVendedor(p),
            criadoEm: formatarDataHora(p.created_at),
            atualizadoEm: formatarDataHora(p.updated_at),
            condicaoPagamento: typeof p.condicao_pagamento === 'string' && p.condicao_pagamento.trim() !== '' ? p.condicao_pagamento.trim() : '—',
            formaPagamento: typeof p.forma_pagamento === 'string' && p.forma_pagamento.trim() !== '' ? p.forma_pagamento.trim() : '—',
            observacoes: typeof p.observacoes === 'string' ? p.observacoes.trim() : '',
            enderecoEntrega: typeof p.endereco_entrega === 'string' ? p.endereco_entrega.trim() : '',
        };
    }

    get itensView() {
        return this.itens.map(itemDaLista);
    }

    get contatoView() {
        const c = this.contato ?? {};
        // O BFF devolve o contato já projetado (`nome`, `documento`, `fone`,
        // `endereco`) — aceitamos também o contato cru do Nexus como fallback.
        const nome = (typeof c.nome === 'string' && c.nome.trim()) || nomeDoContato(c) || this.pedidoView.cliente;
        const documento = typeof c.documento === 'string' ? c.documento : typeof c.cnpj === 'string' ? c.cnpj : '';
        const telefone = typeof c.fone === 'string' ? c.fone : typeof c.phone_number === 'string' ? c.phone_number : '';
        const enderecoCru = enderecoDoContato(c);
        const endereco = (typeof c.endereco === 'string' && c.endereco.trim()) || enderecoCru;
        return {
            nome,
            documento: documento.trim(),
            telefone: telefone.trim(),
            email: typeof c.email === 'string' ? c.email.trim() : '',
            endereco,
        };
    }

    get totaisView() {
        const t = this.totais ?? {};
        return {
            itens: Number(t.itens) || 0,
            subtotal: formatarMoedaCents(t.subtotal_cents),
            desconto: formatarMoedaCents(t.desconto_cents),
            frete: formatarMoedaCents(t.frete_cents),
            total: formatarMoedaCents(t.total_cents),
        };
    }

    @action async tentarNovamente(event) {
        event?.preventDefault?.();
        await this.carregar({ focarResultado: true });
    }

    async carregar(opcoes = {}) {
        this.estado = 'carregando';
        this.erro = null;
        try {
            const res = await carregarPedido(this.args?.id);
            this.pedido = res.pedido;
            this.itens = res.itens;
            this.contato = res.contato;
            this.totais = res.totais;
            this.estado = 'ok';
            if (opcoes.focarResultado) this._focarResultado();
        } catch (erro) {
            this.erro = erroNormalizado(erro);
            this.estado = 'erro';
            this._focarErro();
        }
    }

    // O botão de retry some durante o carregamento: ao concluir, o foco vai para o
    // alerta, para o estado 404 ou para o título do pedido, nunca fica no body.
    _focarErro() {
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            const seletor = this.naoEncontrado ? '[data-test-pedido-nao-encontrado]' : '[data-test-pedido-erro]';
            focarContainer(seletor);
        });
    }

    _focarResultado() {
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            focarContainer('[data-test-pedido-numero]');
        });
    }
}
