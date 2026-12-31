/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P3.2, ver MODIFICATIONS.md). */
/*
 * P3.2 — override mínimo de `LogoIcon` (@fleetbase/ember-ui@0.5.0, AGPL na zona) para a
 * marca white-label: mantém o carregamento do model `brand` do upstream (adaptador →
 * contexto P3.1), troca o `alt` fixo "Fleetbase" e o fallback `/images/icon.png` pelo
 * nome/logo da marca do contexto, com fallback textual "Expedição". Sem redesenho.
 */
import Base from '@fleetbase/ember-ui/components/logo-icon';

export default class MarcaLogoIcon extends Base {
    get displayName() {
        const brand = this.brand || this.args.brand || {};
        const nome = brand.nome || brand.display_name || brand.name;
        return typeof nome === 'string' && nome.trim() ? nome.trim() : 'Expedição';
    }

    get temaAtual() {
        if (typeof document === 'undefined') {
            return 'dark';
        }
        return document.body?.dataset?.theme || document.documentElement?.dataset?.theme || 'dark';
    }

    get logoSrc() {
        const brand = this.brand || this.args.brand || {};
        const claro = brand.logo_claro || brand.logo_url_light || brand.logo_url || brand.icon_url;
        const escuro = brand.logo_escuro || brand.icon_url || brand.logo_url;
        const src = this.temaAtual === 'light' ? claro || escuro : escuro || claro;
        if (typeof src !== 'string' || !src.trim()) {
            return null;
        }
        // P3.2 (segurança, parecer AppSec O3): logo só de mesma origem (`/...`) ou data URL de imagem;
        // esquema externo/arbitrário cai no nome textual "Expedição".
        const url = src.trim();
        return /^\/(?!\/)/.test(url) || /^data:image\/(?:png|svg\+xml|webp|gif);/.test(url) ? url : null;
    }
}
