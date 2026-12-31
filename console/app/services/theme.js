/*
 * P3.2 — override de `ThemeService` (@fleetbase/ember-core@0.5.2, AGPL na zona).
 * Mantém o contrato upstream (currentTheme/activeTheme, setTheme, toggleTheme,
 * syncThemeFromCurrentUser, initialize) e espelha o tema em <html data-theme> e
 * <body data-theme> + classes `light-theme`/`dark-theme` para o pré-paint e a camada
 * nexus/tokens.css. Sem escolha salva no perfil, segue a preferência do sistema
 * (prefers-color-scheme); sem preferência, escuro. A persistência usa o mesmo
 * `currentUser.setOption('theme', ...)` do serviço original.
 */
import ThemeService from '@fleetbase/ember-core/services/theme';

const THEMES = ['light', 'dark'];

export function normalizeTheme(theme) {
    return THEMES.includes(theme) ? theme : 'dark';
}

export default class NexusThemeService extends ThemeService {
    get activeTheme() {
        const userSetTheme = this.currentUser.getOption('theme');

        if (userSetTheme) {
            return normalizeTheme(userSetTheme);
        }

        if (this.initialTheme) {
            return normalizeTheme(this.initialTheme);
        }

        if (typeof window !== 'undefined' && window.matchMedia) {
            if (window.matchMedia('(prefers-color-scheme: light)').matches) {
                return 'light';
            }
            if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
                return 'dark';
            }
        }

        return 'dark';
    }

    set activeTheme(theme) {
        this.applyDocumentTheme(theme);
        this.currentTheme = normalizeTheme(theme);
    }

    /** Escreve o tema no documento inteiro (html + body) sem tocar na escolha salva. */
    applyDocumentTheme(theme) {
        const normalized = normalizeTheme(theme);

        if (typeof document === 'undefined') {
            return normalized;
        }

        const root = document.documentElement;
        const body = document.body;

        if (root) {
            root.setAttribute('data-theme', normalized);
        }
        if (body) {
            body.setAttribute('data-theme', normalized);
            body.classList.remove('light-theme', 'dark-theme');
            body.classList.add(`${normalized}-theme`);
        }

        return normalized;
    }

    /**
     * Aplica e (por padrão) persiste o tema escolhido pelo usuário.
     *
     * @overload
     * @param {'light'|'dark'} [theme]
     * @param {{persist?: boolean}} [options]
     */
    applyTheme(theme = 'dark', options = {}) {
        const persist = options.persist !== false;
        const normalized = normalizeTheme(theme);

        this.applyDocumentTheme(normalized);

        if (persist) {
            this.currentUser.setOption('theme', normalized);
        }

        this.activeTheme = normalized;
        this.trigger('theme.changed', normalized);
    }

    /**
     * Troca o tema do documento sem remover `light-theme`/`dark-theme` nas transições
     * de rota (o tema pertence ao documento; a rota só soma/sai com as classes dela).
     */
    setRoutebodyClassNames(classes = []) {
        if (typeof document === 'undefined') {
            return;
        }
        document.body.classList.add(...[this.routeClassName, `${this.currentTheme}-theme`, ...classes].filter(Boolean));
    }

    removeRoutebodyClassNames(classes = []) {
        if (typeof document === 'undefined') {
            return;
        }
        document.body.classList.remove(...[this.routeClassName, ...classes].filter(Boolean));
    }

    /**
     * Inicializa como o serviço upstream e passa a acompanhar a preferência do sistema
     * enquanto o usuário não escolheu um tema no perfil.
     */
    initialize(options = {}) {
        super.initialize(options);

        if (typeof window !== 'undefined' && window.matchMedia) {
            this._systemTheme = window.matchMedia('(prefers-color-scheme: light)');
            this._onSystemThemeChange = () => {
                if (!this.currentUser.getOption('theme')) {
                    this.applyTheme(this.activeTheme, { persist: false });
                }
            };
            this._systemTheme.addEventListener?.('change', this._onSystemThemeChange);
        }
    }

    willDestroy() {
        this._systemTheme?.removeEventListener?.('change', this._onSystemThemeChange);
        super.willDestroy(...arguments);
    }
}
