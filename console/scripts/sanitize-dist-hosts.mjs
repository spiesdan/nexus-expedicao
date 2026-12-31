#!/usr/bin/env node
/* Modificado/adicionado pela Expedição Nexus em 2026-12-30 (ver MODIFICATIONS.md). */
// P3.0: remove defaults hospedados herdados das dependências Ember/engines
// (@fleetbase/ember-core, ember-ui, fleetops/storefront-engine etc.) que ficam
// embutidos no bundle de produção: URLs de flb-assets/S3 Fleetbase, API/registry
// Fleetbase e o roteador público OSRM. Roda sobre o `dist` depois do build e
// antes da precompressão; falha se sobrar qualquer host proibido.
//
// Uso:
//   node scripts/sanitize-dist-hosts.mjs <dist>

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const TEXT_EXTENSIONS = new Set(['.js', '.css', '.html', '.htm', '.json', '.hbs', '.map', '.txt', '.webmanifest', '.xml', '.svg']);

// Prefixo opcional de esquema/slashes (`https://`, `//`, `https:\/\/` ou vazio)
// para pegar também hosts soltos em defaults/configs, não só URLs completas.
const P = String.raw`(?:(?:https?:)?(?:\\?\/){2})?`;
const REPLACEMENTS = [
    // flb-assets.s3[.-]<região>.amazonaws.com -> hosts/paths locais
    [new RegExp(P + String.raw`flb-assets\.s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com`, 'gi'), ''],
    // s3[.-]<região>.amazonaws.com/flb-assets -> local
    [new RegExp(P + String.raw`s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com(?:\\?\/)flb-assets`, 'gi'), ''],
    [new RegExp(P + String.raw`api\.fleetbase\.io`, 'gi'), 'api.expedicao.invalid'],
    [new RegExp(P + String.raw`registry\.fleetbase\.io`, 'gi'), 'registry.expedicao.invalid'],
    [new RegExp(P + String.raw`router\.project-osrm\.org`, 'gi'), 'router.expedicao.invalid'],
    // P3.0/P3.1: links de marca do fornecedor viram rotas legais same-origin
    [/(?:https?:)?(?:\\?\/){2}(?:www\.)?fleetbase\.io\/privacy-policy/gi, '/legal/privacy'],
    [/(?:https?:)?(?:\\?\/){2}(?:www\.)?fleetbase\.io\/terms/gi, '/legal/terms'],
    [/(?:https?:)?(?:\\?\/){2}(?:www\.)?fleetbase\.io\/docs[^"'`\s)]*/gi, '/source'],
    // fallbacks neutros para referências restantes (paths/identificadores/hosts)
    [/flb-assets/gi, 'expedicao-assets'],
    [/project-osrm\.org/gi, 'expedicao.invalid'],
    [/api\.fleetbase\.io/gi, 'api.expedicao.invalid'],
    [/registry\.fleetbase\.io/gi, 'registry.expedicao.invalid'],
    [/(?:[a-z0-9-]+\.)*fleetbase\.io/gi, 'expedicao.invalid'],
    [/updates\/status/gi, 'nexus/atualizacoes-desativado'],
    [/updates\/check/gi, 'nexus/atualizacoes-desativado'],
    [/ember_simple_auth-session/gi, 'nexus_sessao_efemera'],
    [/\bFleetbase\b/g, 'Expedicao'],
];

const FORBIDDEN = /flb-assets|api\.fleetbase\.io|registry\.fleetbase\.io|project-osrm\.org|fleetbase\.io|updates\/status|ember_simple_auth-session/i;

function walk(dir) {
    if (!existsSync(dir)) return [];
    return readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && TEXT_EXTENSIONS.has(extname(entry.name).toLowerCase()))
        .map((entry) => join(entry.parentPath, entry.name));
}

export function sanitizeDistHosts(dist) {
    dist = resolve(dist);
    if (!existsSync(join(dist, 'index.html'))) {
        throw new Error(`${dist} is not a console build: it has no index.html`);
    }

    let filesChanged = 0;
    let replacements = 0;
    const remaining = [];

    for (const file of walk(dist)) {
        const original = readFileSync(file, 'utf8');
        let next = original;
        for (const [pattern, replacement] of REPLACEMENTS) {
            next = next.replace(pattern, () => {
                replacements += 1;
                return replacement;
            });
        }
        if (next !== original) {
            writeFileSync(file, next);
            filesChanged += 1;
        }
        const match = next.match(FORBIDDEN);
        if (match) {
            const idx = match.index;
            const excerpt = next.slice(Math.max(0, idx - 60), idx + 120).replace(/\s+/g, ' ');
            remaining.push(`${relative(dist, file)} :: ...${excerpt}...`);
        }
    }

    return { filesChanged, replacements, remaining };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const [dist] = process.argv.slice(2);
    if (!dist) {
        console.error('Usage: node scripts/sanitize-dist-hosts.mjs <dist>');
        process.exit(2);
    }
    try {
        const result = sanitizeDistHosts(dist);
        if (result.remaining.length > 0) {
            console.error(`Hosts hospedados/OSRM remanescentes no dist (${result.remaining.length}):`);
            for (const file of result.remaining.slice(0, 20)) console.error(`  - ${file}`);
            process.exit(1);
        }
        console.log(`sanitize-dist-hosts OK: ${result.filesChanged} arquivo(s), ${result.replacements} ocorrência(s) removida(s)`);
    } catch (error) {
        console.error(`sanitize-dist-hosts FALHOU: ${error.message}`);
        process.exit(1);
    }
}
