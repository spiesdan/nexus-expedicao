/* Modificado/adicionado pela Expedição Nexus em 2027-01-01 (P4.2-08 UI — mapa da Operação ao vivo). */
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { action } from '@ember/object';

const OSM_TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const BRASIL = [-15.793889, -47.882778];

function obterLeaflet() {
    if (typeof window === 'undefined') return null;
    return window.L || window.leaflet || null;
}

/**
 * Mapa dos pedidos em rota com posição real (Leaflet carregado pelo engine).
 * Sem posição → fora do mapa; desatualizada → pino com contorno distinto e
 * legenda "Sem sinal recente"; falha de tiles/lib → faixa S-11 e a lista da
 * Operação ao vivo continua disponível. Atribuição OpenStreetMap visível.
 */
export default class NexusP4208MapaAoVivoComponent extends Component {
    @tracked falhou = false;

    _el = null;
    _map = null;
    _camada = null;
    _observer = null;

    get itensComPosicao() {
        const itens = Array.isArray(this.args.itens) ? this.args.itens : [];
        return itens.filter((item) => item?.posicao && Number.isFinite(Number(item.posicao.latitude)) && Number.isFinite(Number(item.posicao.longitude)) && !item.sem_posicao);
    }

    get semPinTexto() {
        const total = Array.isArray(this.args.itens) ? this.args.itens.length : 0;
        const com = this.itensComPosicao.length;
        if (total === 0) return '';
        if (com === 0) return 'Nenhum pedido com posição na janela.';
        return `${com} de ${total} pedidos com posição no mapa.`;
    }

    @action
    inicializar(element) {
        this._el = element;
        const L = obterLeaflet();
        if (!L || typeof L.map !== 'function') {
            this.falhou = true;
            return;
        }
        try {
            this._map = L.map(element, {
                zoomControl: false,
                attributionControl: false,
                scrollWheelZoom: false,
                doubleClickZoom: true,
                boxZoom: false,
            }).setView(BRASIL, 4);
            this._camada = L.layerGroup().addTo(this._map);
            const tiles = L.tileLayer(OSM_TILES, {
                maxZoom: 19,
                minZoom: 3,
                crossOrigin: true,
            });
            tiles.on('tileerror', () => {
                if (!this.isDestroyed && !this.isDestroying) this.falhou = true;
            });
            tiles.addTo(this._map);
            this._atualizarMarcadores();
            if (typeof ResizeObserver !== 'undefined') {
                this._observer = new ResizeObserver(() => {
                    if (this._map && !this.isDestroyed) {
                        try {
                            this._map.invalidateSize({ animate: false });
                        } catch {
                            // mapa já removido
                        }
                    }
                });
                this._observer.observe(element);
            }
        } catch {
            this.falhou = true;
        }
    }

    @action
    atualizarPins() {
        this._atualizarMarcadores();
    }

    _atualizarMarcadores() {
        const L = obterLeaflet();
        if (!this._map || !this._camada || !L) return;
        try {
            this._camada.clearLayers();
            const itens = this.itensComPosicao;
            for (const item of itens) {
                const { latitude, longitude } = item.posicao;
                const desatualizada = Boolean(item.posicao.desatualizada);
                const icone = L.divIcon({
                    className: 'nexus-p42-08-marker',
                    html: `<span class="nexus-p42-08-pin ${desatualizada ? 'is-sem-sinal' : 'is-ok'}" aria-hidden="true"></span>`,
                    iconSize: [22, 22],
                    iconAnchor: [11, 11],
                });
                const titulo = `Pedido ${item.pedido?.numero ?? ''}`;
                L.marker([latitude, longitude], { icon: icone, title: titulo, keyboard: false }).addTo(this._camada);
            }
            const opcoes = { animate: false };
            if (itens.length === 1) {
                this._map.setView([itens[0].posicao.latitude, itens[0].posicao.longitude], 13, opcoes);
            } else if (itens.length > 1) {
                const limites = L.latLngBounds(itens.map((i) => [i.posicao.latitude, i.posicao.longitude]));
                this._map.fitBounds(limites, { ...opcoes, padding: [28, 28], maxZoom: 14 });
            } else {
                this._map.setView(BRASIL, 4, opcoes);
            }
            this._map.invalidateSize({ animate: false });
        } catch {
            this.falhou = true;
        }
    }

    @action
    destruir() {
        try {
            this._observer?.disconnect?.();
        } catch {
            // ignora
        }
        this._observer = null;
        try {
            this._map?.remove?.();
        } catch {
            // ignora
        }
        this._map = null;
        this._camada = null;
        this._el = null;
    }
}
