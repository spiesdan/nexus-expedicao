/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P3.2, ver MODIFICATIONS.md). */
/*
 * P3.2 — marca white-label do console (contrato P3.1: GET /api/v1/expedicao/console/context
 * → `marca { nome, logo_claro, logo_escuro, favicon, rampa_accent }`).
 *
 * Este módulo aplica no documento somente o que é marca:
 *  - paleta: rampa de acento JÁ VALIDADA pelo servidor (nunca calculamos contraste aqui),
 *    no formato `{ claro: { ... }, escuro: { ... } }` (ou plano, vale nos dois temas);
 *  - favicon (URL same-origin `/...` ou data URL de imagem);
 *  - título (nome da marca/instalação) quando o título ainda é o fallback "Expedição".
 *
 * Sem marca/rampa válida, remove o override injetado e vale a paleta Nexus neutra de
 * `app/styles/marca.css` (fallback determinístico; nunca asset/nome do fornecedor).
 * Valores de cor só são aceitos em hex (#rgb/#rgba/#rrggbb/#rrggbbaa) — nada de
 * url()/expressões/strings arbitrárias entram no CSS injetado.
 */

import config from '@fleetbase/console/config/environment';

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const STYLE_ID = 'nexus-marca-rampa';
const TITLE_FALLBACK = 'Expedição';

// PR-Z: fallback do favicon vive sob o rootURL do build (/app/expedicao/console/).
function faviconFallback() {
    const rootPrefix = (config.rootURL || '/').replace(/\/+$/, '');
    return `${rootPrefix}/favicon.svg`;
}

// chave semântica da rampa -> custom properties de marca do contrato --fb-* do console.
export const VARIAVEIS_DE_MARCA = {
    primary: ['--fb-primary', '--fb-auth-primary', '--fb-mod-fleet-ops'],
    primary_hover: ['--fb-primary-hover'],
    primary_fg: ['--fb-primary-fg', '--fb-auth-primary-fg'],
    accent: ['--fb-accent'],
    accent_fg: ['--fb-accent-fg'],
    accent_soft: ['--fb-accent-soft', '--fb-accent-subtle', '--fb-mention-subtle', '--fb-tray-on'],
    link: ['--fb-auth-link', '--fb-split-label', '--fb-mention', '--fb-tray-on-fg'],
    link_hover: ['--fb-auth-link-hover'],
    focus: ['--fb-focus'],
};

export function corValida(valor) {
    return typeof valor === 'string' && HEX.test(valor.trim());
}

function texto(valor) {
    return typeof valor === 'string' && valor.trim() ? valor.trim() : null;
}

function rampaDoTema(rampa, tema) {
    if (!rampa || typeof rampa !== 'object') {
        return null;
    }
    const porTema = rampa[tema];
    if (porTema && typeof porTema === 'object') {
        return porTema;
    }
    const plana = !rampa.claro && !rampa.escuro && typeof rampa === 'object' ? rampa : null;
    return plana;
}

function declaracoes(rampa) {
    if (!rampa || typeof rampa !== 'object') {
        return [];
    }
    const out = [];
    for (const [chave, variaveis] of Object.entries(VARIAVEIS_DE_MARCA)) {
        const valor = rampa[chave];
        if (!corValida(valor)) {
            continue;
        }
        const cor = valor.trim();
        for (const nome of variaveis) {
            out.push(`${nome}: ${cor};`);
        }
        if (chave === 'focus') {
            out.push(`--fb-focus-ring-soft: color-mix(in srgb, ${cor} 26%, transparent);`);
        }
        if (chave === 'link') {
            out.push(`--fb-unread-row: color-mix(in srgb, ${cor} 6%, transparent);`);
        }
    }
    return out;
}

/**
 * CSS dos overrides de marca para a rampa recebida (string vazia se nada válido).
 * Os seletores repetem os do upstream (`:root,[data-theme=light]` e `[data-theme=dark]`)
 * e a <style> é anexada ao fim do <head>, então vencem por ordem de cascata.
 *
 * @param {object|null} rampa
 * @returns {string}
 */
export function cssDaRampa(rampa) {
    const claro = declaracoes(rampaDoTema(rampa, 'claro') || rampaDoTema(rampa, 'light'));
    const escuro = declaracoes(rampaDoTema(rampa, 'escuro') || rampaDoTema(rampa, 'dark'));
    const blocos = [];
    if (claro.length) {
        blocos.push(`:root, [data-theme='light'] { ${claro.join(' ')} }`);
    }
    if (escuro.length) {
        blocos.push(`[data-theme='dark'] { ${escuro.join(' ')} }`);
    }
    return blocos.join('\n');
}

function aplicarFavicon(favicon) {
    const link = document.querySelector('link[rel="icon"]');
    if (!link) {
        return;
    }
    const url = texto(favicon);
    const seguro = url && (/^\/(?!\/)/.test(url) || /^data:image\/(?:png|svg\+xml|webp|gif);/.test(url));
    link.setAttribute('href', seguro ? url : faviconFallback());
}

/**
 * Aplica a marca do contexto ao documento. `marca` nula/ausente restaura o fallback neutro.
 *
 * @param {object|null} marca
 */
export function aplicarMarca(marca) {
    if (typeof document === 'undefined') {
        return;
    }
    const valida = marca && typeof marca === 'object' ? marca : null;

    let style = document.getElementById(STYLE_ID);
    const css = valida ? cssDaRampa(valida.rampa_accent) : '';
    if (css) {
        if (!style) {
            style = document.createElement('style');
            style.id = STYLE_ID;
            document.head.appendChild(style);
        }
        style.textContent = css;
    } else if (style) {
        style.remove();
    }

    aplicarFavicon(valida ? valida.favicon : null);

    const nome = valida ? texto(valida.nome) || texto(valida.display_name) : null;
    if (nome && (!document.title || document.title === TITLE_FALLBACK)) {
        document.title = nome;
    }
}

/**
 * P3.2 — mede o rodapé legal (fixo no rodapé da janela) e publica `--nexus-legal-height`
 * no `<html>`; o CSS encolhe o canvas (`.console-canvas`) na mesma altura, então a
 * taskbar, o mapa e seus controles nunca ficam sob o rodapé em nenhuma largura.
 */
export function observarRodapeLegal() {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
        return;
    }
    const medir = () => {
        const rodape = document.getElementById('nexus-legal-links');
        const visivel = rodape && typeof getComputedStyle === 'function' && getComputedStyle(rodape).display !== 'none';
        const altura = visivel ? Math.round(rodape.getBoundingClientRect().height) : 0;
        document.documentElement.style.setProperty('--nexus-legal-height', `${Math.max(altura, 0)}px`);
    };
    const iniciar = () => {
        medir();
        const rodape = document.getElementById('nexus-legal-links');
        if (!rodape) {
            return;
        }
        if (typeof ResizeObserver !== 'undefined') {
            if (window.__nexusRodapeObserver) {
                window.__nexusRodapeObserver.disconnect();
            }
            window.__nexusRodapeObserver = new ResizeObserver(medir);
            window.__nexusRodapeObserver.observe(rodape);
        }
        window.addEventListener('resize', medir);
    };
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciar, { once: true });
    } else {
        iniciar();
    }
}

/** Aplica `window.__NEXUS_CONTEXT__.marca` quando o BFF entrega o contexto antes do boot. */
export function aplicarMarcaDoContextoGlobal() {
    if (typeof window === 'undefined') {
        return;
    }
    const ctx = window.__NEXUS_CONTEXT__;
    if (ctx && typeof ctx === 'object' && ctx.marca) {
        aplicarMarca(ctx.marca);
    }
    observarRodapeLegal();
}
