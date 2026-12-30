#!/usr/bin/env node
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

// `(?:\\?\/){2}` aceita `//` e `\/\/` (URLs escapadas em sourcemaps/JSON).
const REPLACEMENTS = [
    // https://flb-assets.s3[.-]<região>.amazonaws.com/<caminho> -> /<caminho> (local)
    [/(?:https?:)?(?:\\?\/){2}flb-assets\.s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com/gi, ''],
    // https://s3[.-]<região>.amazonaws.com/flb-assets/<caminho> -> /<caminho>
    [/(?:https?:)?(?:\\?\/){2}s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com(?:\\?\/)flb-assets/gi, ''],
    [/(?:https?:)?(?:\\?\/){2}api\.fleetbase\.io/gi, ''],
    [/(?:https?:)?(?:\\?\/){2}registry\.fleetbase\.io/gi, ''],
    [/(?:https?:)?(?:\\?\/){2}router\.project-osrm\.org/gi, ''],
];

const FORBIDDEN = /flb-assets|api\.fleetbase\.io|registry\.fleetbase\.io|project-osrm\.org/i;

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
        if (FORBIDDEN.test(next)) {
            remaining.push(relative(dist, file));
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
