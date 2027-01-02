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
 * metadado do mapa). `/rota` e `/enderecos` têm estados independentes (C-05):
 * falha de `/rota` mantém mapa e paradas e mostra "Rota indisponível agora."
 * com retry próprio; falha de `/enderecos` (ou da imagem) mostra o fallback do
 * mapa e mantém a rota. O painel P4.1 (`<NexusP41::Panel>`) é renderizado uma
 * vez, abaixo do resumo, com loading/erro próprios.
 */
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { action } from '@ember/object';
import { next } from '@ember/runloop';
import {
    avaliarBlocosCarga,
    carregarBlocoEnderecosCarga,
    carregarBlocoRotaCarga,
    carregarBlocosDoDetalhe,
    carregarCarga,
    erroNormalizado,
    estadoInicialBlocosCarga,
    formatarCentavos,
    formatarDataHora,
    formatarDistancia,
    formatarDuracao,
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

    @tracked blocoRota = estadoInicialBlocosCarga().rota;
    @tracked blocoEnderecos = estadoInicialBlocosCarga().enderecos;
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

    get visaoBlocos() {
        return avaliarBlocosCarga(this.blocoRota, this.blocoEnderecos, this.mapaImgFalhou);
    }

    get rota() {
        return this.visaoBlocos.rota;
    }

    get enderecos() {
        return this.visaoBlocos.enderecos;
    }

    get rotaEstado() {
        return this.visaoBlocos.rotaEstado;
    }

    get enderecosEstado() {
        return this.visaoBlocos.enderecosEstado;
    }

    get rotaErroMensagem() {
        return this.visaoBlocos.rotaErroMensagem;
    }

    get enderecosErroMensagem() {
        return this.visaoBlocos.enderecosErroMensagem;
    }

    get temGeometria() {
        return this.visaoBlocos.temGeometria;
    }

    get semCoordenadas() {
        return this.visaoBlocos.semCoordenadas;
    }

    get mostrarFallbackMapa() {
        return this.visaoBlocos.mostrarFallbackMapa;
    }

    get mostrarImagemMapa() {
        return this.visaoBlocos.mostrarImagemMapa;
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
        if (this.rotaEstado === 'carregando') return 'Carregando rota…';
        if (this.rotaEstado === 'erro') return 'Rota indisponível agora.';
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
            paradas: this.enderecosEstado === 'ok' ? (this.enderecos?.total ?? 0) : '—',
        };
    }

    get paradasTitulo() {
        if (this.enderecosEstado !== 'ok') return 'Paradas';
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
                semPosicao: !(typeof e.latitude === 'number' && Number.isFinite(e.latitude) && typeof e.longitude === 'number' && Number.isFinite(e.longitude)),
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

    _resetarBlocos() {
        const inicial = estadoInicialBlocosCarga();
        this.blocoRota = inicial.rota;
        this.blocoEnderecos = inicial.enderecos;
        this.mapaImgFalhou = false;
    }

    async carregar() {
        this.estado = 'carregando';
        this.erro = null;
        this.detalhe = null;
        this._resetarBlocos();
        try {
            const detalhe = await carregarCarga(this.id);
            if (this.isDestroyed || this.isDestroying) return;
            this.detalhe = detalhe;
            this.estado = 'ok';
            this.carregarBlocos();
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

    /** `/rota` e `/enderecos` carregam em paralelo e cada um resolve/se rejeita sozinho. */
    async carregarBlocos() {
        const { rota, enderecos } = await carregarBlocosDoDetalhe(this.id);
        if (this.isDestroyed || this.isDestroying) return;
        this.blocoRota = rota;
        this.blocoEnderecos = enderecos;
    }

    @action async tentarNovamente(event) {
        event?.preventDefault?.();
        this.estado = 'carregando';
        this.erro = null;
        this._resetarBlocos();
        try {
            const detalhe = await carregarCarga(this.id);
            if (this.isDestroyed || this.isDestroying) return;
            this.detalhe = detalhe;
            this.estado = 'ok';
            this.carregarBlocos();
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

    @action async tentarNovamenteMapa(event) {
        event?.preventDefault?.();
        if (this.enderecosEstado === 'carregando') return;
        this.mapaImgFalhou = false;
        this.blocoEnderecos = { estado: 'carregando', dado: null, erro: null };
        const enderecos = await carregarBlocoEnderecosCarga(this.id);
        if (this.isDestroyed || this.isDestroying) return;
        this.blocoEnderecos = enderecos;
    }

    @action async tentarNovamenteRota(event) {
        event?.preventDefault?.();
        if (this.rotaEstado === 'carregando') return;
        this.blocoRota = { estado: 'carregando', dado: null, erro: null };
        const rota = await carregarBlocoRotaCarga(this.id);
        if (this.isDestroyed || this.isDestroying) return;
        this.blocoRota = rota;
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
