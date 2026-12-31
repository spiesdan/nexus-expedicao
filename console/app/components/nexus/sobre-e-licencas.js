import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { action } from '@ember/object';

/*
 * P3.2 — "Sobre e licenças" (AC-08): diálogo global acessível aberto por links
 * `/#sobre` ou `[data-nexus-about]` e, com `@inline={{true}}`, conteúdo da rota
 * `console.sobre-e-licencas` (`/sobre-e-licencas`). Consome o contexto do BFF quando
 * presente (`window.__NEXUS_CONTEXT__`, contrato P3.1) e cai em "Não configurado"
 * quando não há configuração; nunca inventa controlador, versão ou licença nem
 * chama o endpoint legado de branding.
 */
export default class NexusSobreELicencasComponent extends Component {
    @tracked isOpen = false;
    @tracked brandName = 'Expedição';

    get inline() {
        return Boolean(this.args.inline);
    }

    get visivel() {
        return this.isOpen || this.inline;
    }

    get wrapperClass() {
        return this.inline ? 'nexus-about-page-wrap' : 'nexus-about-backdrop';
    }

    get panelRole() {
        return this.inline ? 'region' : 'dialog';
    }

    get ariaModal() {
        return this.inline ? null : 'true';
    }

    closeButton = null;
    panelElement = null;
    triggerElement = null;
    onHashChange = null;
    onDocumentClick = null;
    onDocumentKeydown = null;

    get context() {
        const ctx = typeof window !== 'undefined' && window.__NEXUS_CONTEXT__;
        return ctx && typeof ctx === 'object' ? ctx : {};
    }

    get marca() {
        return this.context.marca || {};
    }

    get exibicaoMarca() {
        // Contrato P3.1 (marca.nome) + modelo Ember legado (display_name/name) + fallback.
        return this.marca.nome || this.marca.display_name || this.marca.name || this.brandName || 'Expedição';
    }

    get build() {
        return this.context.build || {};
    }

    get versao() {
        return this.build.version || this.build.versao || null;
    }

    get commit() {
        const value = this.build.commit || this.build.commit_curto || null;
        return value ? String(value).slice(0, 12) : null;
    }

    get buildDataHora() {
        return this.build.committed_at || this.build.data_hora || this.build.built_at || null;
    }

    get licenca() {
        return this.build.licenca || null;
    }

    get copyright() {
        return this.build.copyright || null;
    }

    get fonte() {
        return this.context.fonte || {};
    }

    get sourceUrl() {
        return this.build.source_url || this.fonte.url || '/source';
    }

    get terceirosUrl() {
        return this.build.terceiros_url || this.fonte.terceiros_url || '/source/third-party';
    }

    get controlador() {
        return this.context.controlador || {};
    }

    get dpoCanal() {
        const c = this.controlador;
        return c.dpo_canal || c.dpo_ou_canal || c.dpo || c.canal_privacidade || null;
    }

    get controladorConfigurado() {
        const c = this.controlador;
        return Boolean(c.nome || c.razao_social || c.cnpj || this.dpoCanal);
    }

    get politicaUrl() {
        return this.controlador.politica_url || null;
    }

    get termosUrl() {
        return this.controlador.termos_url || null;
    }

    get buildResumo() {
        const partes = [];
        if (this.versao) {
            partes.push(`Versão ${this.versao}`);
        }
        if (this.commit) {
            partes.push(`commit ${this.commit}`);
        }
        if (this.buildDataHora) {
            partes.push(this.formatarDataHora(this.buildDataHora));
        }
        return partes.length ? partes.join(' · ') : null;
    }

    formatarDataHora(value) {
        try {
            const date = new Date(value);
            if (Number.isNaN(date.getTime())) {
                return String(value);
            }
            return new Intl.DateTimeFormat('pt-BR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                timeZone: 'America/Sao_Paulo',
            }).format(date);
        } catch (error) {
            return String(value);
        }
    }

    @action
    setup() {
        this.onHashChange = () => this.syncFromHash();
        this.onDocumentClick = (event) => {
            const anchor = event.target?.closest?.('[data-nexus-about]');
            if (anchor) {
                event.preventDefault();
                this.triggerElement = anchor;
                this.open();
                if (window.location.hash !== '#sobre') {
                    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#sobre`);
                }
            }
        };
        this.onDocumentKeydown = (event) => {
            if (this.isOpen) {
                this.handleDialogKeydown(event);
            }
        };

        window.addEventListener('hashchange', this.onHashChange);
        document.addEventListener('click', this.onDocumentClick);
        document.addEventListener('keydown', this.onDocumentKeydown);
        this.syncFromHash();
    }

    @action
    teardown() {
        window.removeEventListener('hashchange', this.onHashChange);
        document.removeEventListener('click', this.onDocumentClick);
        document.removeEventListener('keydown', this.onDocumentKeydown);
        document.body.classList.remove('nexus-dialog-open');
    }

    syncFromHash() {
        if (this.inline) {
            return;
        }
        if (window.location.hash === '#sobre') {
            this.open();
        } else {
            this.close();
        }
    }

    @action
    setCloseButton(element) {
        this.closeButton = element;
    }

    @action
    setPanel(element) {
        this.panelElement = element;
    }

    @action
    onBackdrop(event) {
        if (this.inline) {
            return;
        }
        if (event.target === event.currentTarget) {
            this.close(event);
        }
    }

    @action
    stopPropagation(event) {
        event.stopPropagation();
    }

    @action
    open() {
        this.isOpen = true;
        document.body.classList.add('nexus-dialog-open');
        requestAnimationFrame(() => {
            this.closeButton?.focus();
        });
    }

    @action
    close(event) {
        if (event?.preventDefault) {
            event.preventDefault();
        }
        if (!this.isOpen) {
            return;
        }
        this.isOpen = false;
        document.body.classList.remove('nexus-dialog-open');
        if (window.location.hash === '#sobre') {
            window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
        }
        const trigger = this.triggerElement;
        this.triggerElement = null;
        if (trigger && typeof trigger.focus === 'function') {
            trigger.focus();
        } else if (this.closeButton) {
            this.closeButton.focus();
        }
    }

    handleDialogKeydown(event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            this.close();
            return;
        }
        if (event.key !== 'Tab' || !this.panelElement) {
            return;
        }
        const focusable = Array.from(
            this.panelElement.querySelectorAll(
                'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )
        ).filter((element) => element.offsetParent !== null);
        if (focusable.length === 0) {
            return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    }
}
