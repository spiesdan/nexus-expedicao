/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (Cargas F1 leitura — detalhe, mapa/rota e P4.1). */
/**
 * Detalhe da Carga — F1 somente leitura.
 *
 * Consome:
 *   GET /api/v1/expedicao-bff/cargas/{id}            → cabeçalho, itens, resumos
 *   GET /api/v1/expedicao-bff/cargas/{id}/rota       → geometria salva + paradas
 *   GET /api/v1/expedicao-bff/cargas/{id}/enderecos  → paradas numeradas + mapa
 *   GET /api/v1/expedicao-bff/cargas/{id}/mapa       → imagem same-origin no <img>
 *
 * O BFF é a autoridade (tenant, coordenadas, numeração pino↔parada, polyline e
 * metadado do mapa). Falha de /rota ou /enderecos não derruba o detalhe: o
 * bloco do mapa mostra fallback explícito com "Tentar novamente". O painel
 * P4.1 (`<NexusP41::Panel>`) é renderizado uma vez, abaixo do resumo, com
 * loading/erro próprios.
 */
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { action } from '@ember/object';
import { next } from '@ember/runloop';
import {
    carregarCarga,
    carregarEnderecosCarga,
    carregarRotaCarga,
    erroNormalizado,
    formatarCentavos,
    formatarDataHora,
    formatarDistancia,
    formatarDuracao,
    geometriaDaRota,
    mapaDaCarga,
    numeroDaCarga,
    rotuloFonte,
    rotuloNaCarga,
    rotuloPrecisao,
    rotuloStatusCarga,
    tomStatusCarga,
    urlDoMapaCarga,
    uuidValido,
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

function textoOuVazio(valor) {
    return typeof valor === 'string' ? valor.trim() : '';
}

export default class NexusCargasDetalheComponent extends Component {
    @tracked estado = 'carregando';
    @tracked erro = null;
    @tracked detalhe = null;

    @tracked blocoEstado = 'carregando';
    @tracked blocoErro = null;
    @tracked rota = null;
    @tracked enderecos = { total: 0, itens: [] };
    @tracked mapaImgFalhou = false;

    constructor() {
        super(...arguments);
        this.id = this.args?.id;
        this.carregar();
    }

    get naoEncontrado() {
        return this.estado === 'erro' && this.erro?.status === 404;
    }

    get carga() {
        return this.detalhe?.carga ?? {};
    }

    get cargaView() {
        const c = this.carga;
        const placa = textoOuVazio(c.placa);
        const tipo = textoOuVazio(c.veiculo_tipo);
        const motorista = textoOuVazio(c.motorista_nome);
        const fatoPlaca = placa ? `Placa ${placa}${tipo ? ` · ${tipo}` : ''}` : tipo;
        return {
            numero: numeroDaCarga(c.numero),
            statusRotulo: rotuloStatusCarga(c.status),
            statusTom: tomStatusCarga(c.status),
            fatoPlaca,
            fatoMotorista: motorista ? `Motorista: ${motorista}` : '',
            criadaEm: formatarDataHora(c.created_at),
        };
    }

    get urlMapa() {
        return urlDoMapaCarga(this.id);
    }

    get mapaInfo() {
        return mapaDaCarga(this.enderecos);
    }

    get temGeometria() {
        return Boolean(this.rota) && geometriaDaRota(this.rota);
    }

    get temAlgumaCoordenada() {
        const itens = Array.isArray(this.enderecos?.itens) ? this.enderecos.itens : [];
        return itens.some((item) => {
            const e = item?.endereco;
            return (
                e &&
                typeof e.latitude === 'number' &&
                Number.isFinite(e.latitude) &&
                typeof e.longitude === 'number' &&
                Number.isFinite(e.longitude)
            );
        });
    }

    get semCoordenadas() {
        return this.blocoEstado === 'ok' && !this.temAlgumaCoordenada && !this.temGeometria;
    }

    get mostrarFallbackMapa() {
        return this.blocoEstado === 'erro' || (this.blocoEstado === 'ok' && this.mapaImgFalhou);
    }

    get mostrarImagemMapa() {
        return this.blocoEstado === 'ok' && !this.mapaImgFalhou && !this.semCoordenadas;
    }

    get altMapa() {
        const numero = this.carga?.numero;
        const n = this.enderecos?.total ?? 0;
        return `Mapa da carga ${numero ?? ''} com ${n} paradas numeradas`;
    }

    get rotaVersao() {
        const v = this.detalhe?.rota?.versao ?? this.rota?.carga?.rota_versao ?? 0;
        return Number.isFinite(Number(v)) ? Number(v) : 0;
    }

    get rotaDistancia() {
        return formatarDistancia(this.detalhe?.rota?.distancia_m ?? this.rota?.carga?.distancia_m);
    }

    get rotaDuracao() {
        return formatarDuracao(this.detalhe?.rota?.duracao_s ?? this.rota?.carga?.duracao_s);
    }

    get rotaResumo() {
        if (this.blocoEstado === 'carregando') return 'Carregando rota…';
        if (this.blocoEstado === 'erro') return 'Rota indisponível agora.';
        if (!this.temGeometria) return 'Sem rota salva';
        return `Versão ${this.rotaVersao} · ${this.rotaDistancia} · ${this.rotaDuracao}`;
    }

    get rotaLegenda() {
        return `Rota salva · versão ${this.rotaVersao} · ${this.rotaDistancia} · ${this.rotaDuracao}`;
    }

    get resumoView() {
        return {
            criadaEm: this.cargaView.criadaEm,
            pedidos: this.detalhe?.resumo?.total_pedidos ?? 0,
            paradas: this.blocoEstado === 'ok' ? this.enderecos?.total ?? 0 : '—',
        };
    }

    get paradasTitulo() {
        if (this.blocoEstado !== 'ok') return 'Paradas';
        return `Paradas (${this.enderecos?.total ?? 0})`;
    }

    get paradasView() {
        const itens = Array.isArray(this.enderecos?.itens) ? this.enderecos.itens : [];
        const porDestino = new Map();
        for (const parada of this.rota?.paradas ?? []) {
            if (parada && typeof parada.destination_id === 'string' && parada.destination_id !== '') {
                porDestino.set(parada.destination_id, parada);
            }
        }
        return itens.map((item, indice) => {
            const e = item.endereco;
            const correspondente = porDestino.get(item.destination_id);
            const numerosPedido = Array.isArray(correspondente?.pedidos)
                ? correspondente.pedidos
                      .map((p) => p?.numero)
                      .filter((n) => n !== null && n !== undefined && String(n).trim() !== '')
                      .map((n) => String(n))
                : [];
            const cliente = textoOuVazio(correspondente?.cliente);
            const totalCents = typeof correspondente?.total_cents === 'number' ? correspondente.total_cents : null;
            const confirmadaPor = textoOuVazio(e.entrada_confirmada_por);
            return {
                numero: item.numero ?? indice + 1,
                destinationId: item.destination_id,
                endereco: textoOuVazio(e.endereco) || 'Endereço não informado',
                semPosicao: !(
                    typeof e.latitude === 'number' &&
                    Number.isFinite(e.latitude) &&
                    typeof e.longitude === 'number' &&
                    Number.isFinite(e.longitude)
                ),
                precisao: rotuloPrecisao(e.precisao),
                fonte: rotuloFonte(e.fonte),
                confirmada: Boolean(e.entrada_confirmada_em),
                confirmadaEm: e.entrada_confirmada_em ? formatarDataHora(e.entrada_confirmada_em) : '',
                // UUID cru nunca vai para a tela (nome do ator só quando existir e não for id).
                confirmadaPor: confirmadaPor !== '' && !uuidValido(confirmadaPor) ? confirmadaPor : '',
                cliente: cliente !== '?' ? cliente : '',
                pedidosTexto: numerosPedido.length > 0 ? `Pedido${numerosPedido.length > 1 ? 's' : ''} ${numerosPedido.join(', ')}` : '',
                totalFormatado: totalCents !== null ? formatarCentavos(totalCents) : '',
            };
        });
    }

    get itensView() {
        const itens = Array.isArray(this.detalhe?.itens) ? this.detalhe.itens : [];
        return itens.map((item) => {
            const pedido = item?.pedido && typeof item.pedido === 'object' ? item.pedido : {};
            const numeroBruto = pedido.numero;
            const mercos = pedido.numero_mercos;
            const numero =
                numeroBruto !== null && numeroBruto !== undefined && String(numeroBruto).trim() !== ''
                    ? String(numeroBruto)
                    : mercos !== null && mercos !== undefined && String(mercos).trim() !== ''
                      ? `Mercos ${mercos}`
                      : '—';
            return {
                id: textoOuVazio(item?.id),
                orderUuid: uuidValido(item?.order_id) ? item.order_id.trim() : '',
                numero,
                cliente: textoOuVazio(pedido.cliente_nome) || 'Sem nome',
                statusRotulo: rotuloNaCarga(item?.status),
                totalFormatado: formatarCentavos(pedido.total_cents),
            };
        });
    }

    async carregar() {
        this.estado = 'carregando';
        this.erro = null;
        this.detalhe = null;
        this.rota = null;
        this.enderecos = { total: 0, itens: [] };
        this.blocoEstado = 'carregando';
        this.blocoErro = null;
        this.mapaImgFalhou = false;
        try {
            const detalhe = await carregarCarga(this.id);
            if (this.isDestroyed || this.isDestroying) return;
            this.detalhe = detalhe;
            this.estado = 'ok';
            this.carregarBlocoMapa();
            next(() => {
                if (this.isDestroyed || this.isDestroying) return;
                focarContainer('[data-test-carga-titulo]');
            });
        } catch (erro) {
            if (this.isDestroyed || this.isDestroying) return;
            this.erro = erroNormalizado(erro);
            this.estado = 'erro';
            this._focarErro();
        }
    }

    async carregarBlocoMapa() {
        this.blocoEstado = 'carregando';
        this.blocoErro = null;
        this.mapaImgFalhou = false;
        try {
            const [rota, enderecos] = await Promise.all([carregarRotaCarga(this.id), carregarEnderecosCarga(this.id)]);
            if (this.isDestroyed || this.isDestroying) return;
            this.rota = rota;
            this.enderecos = enderecos;
            this.blocoEstado = 'ok';
        } catch (erro) {
            if (this.isDestroyed || this.isDestroying) return;
            this.blocoErro = erroNormalizado(erro);
            this.blocoEstado = 'erro';
        }
    }

    @action async tentarNovamente(event) {
        event?.preventDefault?.();
        this.estado = 'carregando';
        this.erro = null;
        try {
            const detalhe = await carregarCarga(this.id);
            if (this.isDestroyed || this.isDestroying) return;
            this.detalhe = detalhe;
            this.estado = 'ok';
            this.carregarBlocoMapa();
            next(() => {
                if (this.isDestroyed || this.isDestroying) return;
                focarContainer('[data-test-carga-titulo]');
            });
        } catch (erro) {
            if (this.isDestroyed || this.isDestroying) return;
            this.erro = erroNormalizado(erro);
            this.estado = 'erro';
            this._focarErro();
        }
    }

    @action tentarNovamenteMapa(event) {
        event?.preventDefault?.();
        this.carregarBlocoMapa();
    }

    @action mapaFalhou() {
        this.mapaImgFalhou = true;
    }

    _focarErro() {
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            if (!focarContainer('[data-test-carga-erro]')) focarContainer('[data-test-carga-nao-encontrado]');
        });
    }
}
