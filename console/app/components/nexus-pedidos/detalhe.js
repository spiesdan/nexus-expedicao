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
        return {
            nome: nomeDoContato(c) || this.pedidoView.cliente,
            documento: typeof c.cnpj === 'string' && c.cnpj.trim() !== '' ? c.cnpj.trim() : '',
            telefone: typeof c.phone_number === 'string' && c.phone_number.trim() !== '' ? c.phone_number.trim() : '',
            email: typeof c.email === 'string' && c.email.trim() !== '' ? c.email.trim() : '',
            endereco: enderecoDoContato(c),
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
        await this.carregar();
    }

    async carregar() {
        this.estado = 'carregando';
        this.erro = null;
        try {
            const res = await carregarPedido(this.args?.id);
            this.pedido = res.pedido;
            this.itens = res.itens;
            this.contato = res.contato;
            this.totais = res.totais;
            this.estado = 'ok';
        } catch (erro) {
            this.erro = erroNormalizado(erro);
            this.estado = 'erro';
        }
    }
}
