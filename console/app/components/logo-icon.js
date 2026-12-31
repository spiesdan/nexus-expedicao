import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';

/*
 * P3.2 — override de `LogoIcon` (origem: @fleetbase/ember-ui@0.5.0, AGPL na zona).
 * Mudanças: sem `alt="Fleetbase"`, sem fallback `/images/icon.png`; usa o nome/logo
 * do contexto de marca quando existir e cai no texto "Expedição" (sem asset do fornecedor).
 */
const DEFAULT_SIZE = 8;

export default class LogoIconComponent extends Component {
    @tracked size = DEFAULT_SIZE;
    @tracked brand;
    @tracked ready = true;

    sizeMap = { 4: 16, 5: 20, 7: 28, 8: 32, 10: 40, 12: 48, 16: 64, 20: 80 };

    constructor() {
        super(...arguments);
        const requested = parseInt(this.args.size, 10);
        this.size = Number.isNaN(requested) ? DEFAULT_SIZE : requested;
        if (this.args.brand) {
            this.brand = this.args.brand;
        }
    }

    get px() {
        return this.sizeMap[this.size] || 32;
    }

    get contextMarca() {
        // Contrato P3.1: marca{nome, logo_claro, logo_escuro, favicon, acento}.
        const ctx = typeof window !== 'undefined' && window.__NEXUS_CONTEXT__;
        return ctx && typeof ctx === 'object' && ctx.marca && typeof ctx.marca === 'object' ? ctx.marca : null;
    }

    get displayName() {
        const brand = this.brand || this.args.brand;
        const name = this.contextMarca?.nome || brand?.nome || brand?.display_name || brand?.name;
        return typeof name === 'string' && name.trim() ? name.trim() : 'Expedição';
    }

    get logoSrc() {
        const brand = this.brand || this.args.brand;
        return (
            this.contextMarca?.logo_claro ||
            this.contextMarca?.logo_escuro ||
            brand?.logo_claro ||
            brand?.logo_url_light ||
            brand?.logo_url ||
            brand?.logo_escuro ||
            brand?.icon_url ||
            null
        );
    }

}
