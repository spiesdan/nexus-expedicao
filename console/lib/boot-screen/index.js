/* Modificado/adicionado pela Expedição Nexus em 2026-12-30 (ver MODIFICATIONS.md). */
/* eslint-env node */
'use strict';

const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');

/**
 * The start screen: what the console draws while it loads (see README.md).
 *
 * P3.0/P3.1: the boot CSS and scripts are emitted as same-origin, content-hashed
 * static assets instead of inline `<style>`/`<script>` blocks, so the strict
 * `script-src 'self'` CSP works without `'unsafe-inline'`/hashes/nonces.
 * `contentFor` writes placeholders into index.html; `writeAssets` (called from
 * postBuild) writes the hashed files and replaces the placeholders.
 */
const FILES = {
    'nexus-boot-config': () => '',
    'nexus-boot-head': () => js('boot-head.js'),
    'nexus-boot-requests': () => js('boot-requests.js'),
    'nexus-boot-screen': () => js('boot-screen.js'),
    'nexus-boot-screen.css': () => css('boot-screen.css'),
};

const PLACEHOLDERS = {
    'nexus-boot-screen.css': '__NEXUS_BOOT_CSS__',
    'nexus-boot-config': '__NEXUS_BOOT_CONFIG__',
    'nexus-boot-requests': '__NEXUS_BOOT_REQUESTS__',
    'nexus-boot-head': '__NEXUS_BOOT_HEAD__',
    'nexus-boot-screen': '__NEXUS_BOOT_SCREEN__',
};

function read(file) {
    return fs.readFileSync(path.join(__dirname, file), 'utf8');
}

/** Where the API is, for boot-requests.js. No token/tenant/PII is interpolated. */
function bootConfig({ environment, API = {}, APP = {} } = {}) {
    const settings = {
        host: API.host,
        namespace: API.namespace,
        version: APP.version,
        disableRuntimeConfig: APP.disableRuntimeConfig,
        isProduction: environment === 'production',
    };
    return `window.fleetbaseBootConfig = ${JSON.stringify(settings).replace(/</g, '\\u003c')};`;
}

/** Drops comments and indentation. The sources keep `//` comments on lines of their own. */
function js(file) {
    return read(file)
        .replace(/^\s*\/\*[\s\S]*?\*\/\s*$/gm, '')
        .replace(/^\s*\/\/.*$/gm, '')
        .replace(/^\s+/gm, '')
        .trim();
}

function css(file) {
    return read(file)
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\s+/g, ' ')
        .replace(/\s*([{};,])\s*/g, '$1')
        .replace(/;}/g, '}')
        .trim();
}

function hash(content) {
    return createHash('sha256').update(content).digest('hex').slice(0, 32);
}

/** The hashed assets for a build, keyed by their final filename under assets/. */
function buildFiles(config = {}) {
    const raw = {};
    for (const [name, build] of Object.entries(FILES)) {
        const fileName = path.extname(name) ? name : `${name}.js`;
        const content = name === 'nexus-boot-config' ? `${bootConfig(config)}\n` : build();
        raw[fileName] = content;
    }

    const out = {};
    for (const [name, content] of Object.entries(raw)) {
        const ext = path.extname(name);
        const base = name.slice(0, -ext.length);
        out[`${base}-${hash(content)}${ext}`] = content;
    }
    return out;
}

function contentFor(type) {
    if (type === 'boot-head') {
        return `<link rel="stylesheet" href="__NEXUS_BOOT_CSS__">\n<script src="__NEXUS_BOOT_CONFIG__"></script>\n<script src="__NEXUS_BOOT_REQUESTS__"></script>\n<script src="__NEXUS_BOOT_HEAD__"></script>`;
    }
    if (type === 'boot-screen') {
        return `<script src="__NEXUS_BOOT_SCREEN__"></script>`;
    }
    return null;
}

/** Writes assets/nexus-boot-*.{js,css} into dist and fills index.html placeholders. */
function writeAssets(distDir, config = {}) {
    const assetDir = path.join(distDir, 'assets');
    fs.mkdirSync(assetDir, { recursive: true });

    // PR-Z: build com ROOT_URL (ex.: /app/expedicao/console/) publica o console
    // sob prefixo; os assets de boot precisam nascer com o prefixo, não na raiz
    // do host. Sem prefixo (rootURL '/') o resultado segue /assets/...
    const rootPrefix = String(config.rootURL || '/').replace(/\/+$/, '');
    const files = buildFiles(config);
    const urls = {};
    for (const [name, content] of Object.entries(files)) {
        fs.writeFileSync(path.join(assetDir, name), content);
        const unhashed = name.replace(/-[0-9a-f]{32}(?=\.\w+$)/, '');
        urls[unhashed] = `${rootPrefix}/assets/${name}`;
    }

    const indexPath = path.join(distDir, 'index.html');
    if (!fs.existsSync(indexPath)) {
        throw new Error('[boot-screen] dist/index.html não encontrado para preencher os assets de boot');
    }
    let html = fs.readFileSync(indexPath, 'utf8');
    for (const [name, placeholder] of Object.entries(PLACEHOLDERS)) {
        const unhashed = path.extname(name) ? name : `${name}.js`;
        if (!urls[unhashed]) {
            throw new Error(`[boot-screen] asset de boot ausente: ${unhashed}`);
        }
        html = html.split(placeholder).join(urls[unhashed]);
    }
    if (/__NEXUS_BOOT_[A-Z_]+__/.test(html)) {
        throw new Error('[boot-screen] placeholder de boot não resolvido no index.html');
    }
    fs.writeFileSync(indexPath, html);
    return urls;
}

module.exports = {
    contentFor,
    writeAssets,
    buildFiles,
};
