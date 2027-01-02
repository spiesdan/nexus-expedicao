#!/usr/bin/env node
/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (ver MODIFICATIONS.md). */
// PR-Z: verificação independente do SRI do dist/index.html no job `console`.
// Falha se qualquer <script src> ou <link rel="stylesheet" href> local
// (inclusive os boot assets nexus-boot-*) estiver sem `integrity` não vazio,
// com algoritmo/digest inválido ou com hash que não bate com o arquivo final
// sob o rootURL do build (meta nexus-root-url). Roda depois do
// sanitize-dist-hosts.mjs, que injeta/recalcula o SRI no build prefixado.
//
// Uso:
//   node scripts/verify-index-sri.mjs <dist>

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { rootPathFromHtml, SRI_ALGORITHMS } from './sanitize-dist-hosts.mjs';

function parseAttributes(tag) {
    const attributes = {};
    const attribute = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*"([^"]*)"/g;
    let match;
    while ((match = attribute.exec(tag))) {
        attributes[match[1].toLowerCase()] = match[2];
    }
    return attributes;
}

function localFile(dist, rootPath, rawUrl) {
    const cleanUrl = rawUrl.replace(/[?#].*$/, '');
    let urlPath;
    try {
        urlPath = decodeURIComponent(cleanUrl);
    } catch {
        urlPath = cleanUrl;
    }
    if (!urlPath.startsWith('/')) {
        throw new Error(`asset local deve ser absoluto no rootURL: ${rawUrl}`);
    }
    let relPath = urlPath.slice(1);
    if (rootPath) {
        if (relPath === rootPath) {
            relPath = '';
        } else if (relPath.startsWith(`${rootPath}/`)) {
            relPath = relPath.slice(rootPath.length + 1);
        } else {
            throw new Error(`asset local fora do rootURL /${rootPath}/: ${rawUrl}`);
        }
    }
    const filePath = join(dist, relPath);
    if (filePath !== dist && !filePath.startsWith(dist + sep)) {
        throw new Error(`caminho fora do dist: ${rawUrl}`);
    }
    return filePath;
}

/**
 * Valida o SRI de todos os scripts/stylesheet locais do index.html.
 * @returns {{checked: number, assets: string[]}}
 */
export function verifyIndexIntegrity(dist) {
    dist = resolve(dist);
    const indexPath = join(dist, 'index.html');
    if (!existsSync(indexPath)) {
        throw new Error(`${dist} is not a console build: it has no index.html`);
    }
    const html = readFileSync(indexPath, 'utf8');
    const rootPath = rootPathFromHtml(html);
    const assets = [];
    let checked = 0;

    for (const match of html.matchAll(/<(script|link)\b[^>]*>/gi)) {
        const tag = match[0];
        const attributes = parseAttributes(tag);
        const isScript = match[1].toLowerCase() === 'script' && attributes.src !== undefined;
        const isStylesheet = match[1].toLowerCase() === 'link' && /(?:^|\s)stylesheet(?:\s|$)/i.test(attributes.rel || '') && attributes.href !== undefined;
        if (!isScript && !isStylesheet) {
            continue;
        }
        const url = isScript ? attributes.src : attributes.href;
        if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url || '')) {
            continue;
        }
        const filePath = localFile(dist, rootPath, url);
        if (!existsSync(filePath) || !statSync(filePath).isFile()) {
            throw new Error(`index.html: asset local ausente no dist: ${url}`);
        }
        const integrity = (attributes.integrity || '').trim();
        if (!integrity) {
            throw new Error(`index.html: asset local sem integrity: ${tag.slice(0, 160)}`);
        }
        const tokens = integrity.split(/\s+/);
        const content = readFileSync(filePath);
        let strength = 0;
        for (const token of tokens) {
            const sepIndex = token.indexOf('-');
            const algorithm = sepIndex > 0 ? token.slice(0, sepIndex).toLowerCase() : '';
            const digest = sepIndex > 0 ? token.slice(sepIndex + 1) : '';
            if (!SRI_ALGORITHMS.includes(algorithm) || !/^[A-Za-z0-9+/]+={0,2}$/.test(digest)) {
                throw new Error(`index.html: integrity inválido (${token}) em ${url}`);
            }
            const expected = createHash(algorithm).update(content).digest('base64');
            if (digest !== expected) {
                throw new Error(`index.html: integrity não confere com ${url} (${algorithm})`);
            }
            strength += 1;
        }
        if (strength === 0) {
            throw new Error(`index.html: integrity vazio em ${url}`);
        }
        checked += 1;
        assets.push(url);
    }

    if (checked === 0) {
        throw new Error('index.html: nenhum asset local (script/stylesheet) para validar SRI');
    }
    return { checked, assets };
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
    const [dist] = process.argv.slice(2);
    if (!dist) {
        console.error('Usage: node scripts/verify-index-sri.mjs <dist>');
        process.exit(2);
    }
    try {
        const result = verifyIndexIntegrity(dist);
        console.log(`verify-index-sri OK: ${result.checked} asset(s) local(is) com integrity válido`);
    } catch (error) {
        console.error(`verify-index-sri FALHOU: ${error.message}`);
        process.exit(1);
    }
}
