#!/usr/bin/env node
/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P3.2, ver MODIFICATIONS.md). */
// Gate V-02: falha se um literal inglês conhecido do fleetops-engine (ou resíduo
// de tradução errada) sobreviver no bundle de produção do console. O patch
// versionado do pacote 0.8.1 (console/patches/@fleetbase__fleetops-engine@0.8.1.patch)
// traduz os .hbs/.js do engine; este gate impede regressão no dist.
//
// Varre apenas os bundles de aplicação (engine-*.js de cada engine, sem
// engine-vendor-*, e console-*.js); o catálogo en-us do vendor.js é fallback
// interno e não é renderizado.
//
// Uso: node scripts/check-engine-ptbr.mjs <dist>
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const KNOWN_ENGLISH = [
    // Exemplos da lista do TL/Design (literais .hbs do engine e toast do controller)
    'Not on a manifest.',
    'What happened',
    'What went wrong',
    'Edit customer',
    'Drag to reorder stops',
    'Dispatch or update the order to create activity',
    'Try adjusting your filters',
    'Notification settings successfully saved.',
    // Rodada RQA/Design (D-02/D-03): resíduos que existiam no artifact 6ccd2381
    'Dirigindo para a esquerda',
    'Custom field',
    'Pick a day',
    'File Size',
    'Counting…',
    'Actions for',
    'Changes affect sync',
    'of 100',
    'an SMS',
    'Too late',
    'Nenhum driver',
    'driver enviado',
    'driver está obsoleta',
    'Desistência',
    'desistência',
    'Fleetbase_Order_Import_Template',
    'Live Fleet Map',
    // Rodada RQA no head 144bd8e1 (B-01): resíduos que sobraram no engine-*.js
    'Ofereça para',
    '"driver":"drivers"',
    "'driver':'drivers'",
    '"Offer"',
    "'Offer'",
    '"1st","2nd","3rd"',
    "'1st','2nd','3rd'",
    'saves ${',
    ' free ${',
    'Editar driver',
    'Adicione seus drivers',
    '"Processed":"Unprocessed"',
    "'Processed':'Unprocessed'",
    'Event marked processed.',
    'Fuel transactions appear here',
    'Provider trip/order reference',
    'Iniciar upload',
    'todos os drivers disponíveis',
    'aplicativo de driver',
    'Fleet-ops atualiza',
    'Deep link copied',
    'Web link copied. It works for 30 minutes.',
];

/**
 * Padrões de resíduo que não são um literal fixo: plurais/interpolações
 * compilados por template literals e o helper de contagem que concatenava
 * `key` + `s` em inglês. (RQA B-01/B-03.)
 */
export const KNOWN_ENGLISH_PATTERNS = [
    // plural ternário "driver"/"drivers" em qualquer variável minificada
    /["']driver["']\s*:\s*["']drivers["']/,
    // contagem `${n} ${"key"}${n === 1 ? "" : "s"}` (order-changes.js)
    /["']key["']\}\$\{[^}]*\?["']{2}:["']s["']\}/,
    // ordinal em inglês em template: `${n}th` / "1st"/"2nd"/"3rd"
    /`\$\{[^}]*\}th`/,
    // "free driver(s)" / "saves N" em template compilado
    /\bfree\s+\$\{[^}]*\?\s*["']driver["']\s*:\s*["']drivers["']\}/,
    /\bsaves\s+\$\{/,
];

/**
 * B-02 (parecer Design/UX + RQA no head 8f3ac458): famílias de textos visíveis em
 * inglês que viviam no bundle do fleetops-engine. A varredura destes literais é
 * restrita ao bundle do fleetops-engine (outros engines têm strings próprias).
 */
export const KNOWN_FLEETOPS_ENGLISH = [
    // preview de pedido por IA
    '"Cancelled"',
    '"Ready"',
    '"Needs info"',
    // status/diagnóstico de provedor de combustível e telemática
    '"Syncing"',
    '"Needs attention"',
    '"Configured"',
    '"Run Test"',
    '"Testing provider credentials..."',
    '"Sandbox / test account"',
    '"Production"',
    '"Sync job"',
    '"Environment"',
    '"Host"',
    '"Authentication"',
    // abas do drawer do mapa
    '"Routes"',
    '"Places"',
    '"Positions"',
    // eventos de geofence (chaves preservadas; rótulos PT-BR)
    '"Entered"',
    '"Exited"',
    '"Dwelled"',
    // dimensões de veículo, HUD e status
    '"Length"',
    '"Width"',
    '"Height"',
    '"Late"',
    '"None"',
    '"Published"',
    '"Synced"',
    // fallbacks e rótulos visíveis
    '"Book"',
    '"Unattached"',
    '"Requested dates "',
    '" Border Color"',
    '"Latitude, longitude"',
    '"Unnamed resource"',
    '"Someone"',
    '"Resource"',
    '"Maintenance"',
    '"Attached asset"',
];

/**
 * Padrões de B-02/glossário: fraseado `operadora` → transportadora, `Livro(s)` →
 * reserva/Reservar e a sigla mistraduzida `HEC` → Previsão. Restritos ao
 * fleetops-engine.
 */
export const KNOWN_FLEETOPS_PATTERNS = [
    /\boperadoras?\b/,
    /\bLivros?\b/,
    /\bHEC\b/,
];

function walk(directory, found = []) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const full = join(directory, entry.name);
        if (entry.isDirectory()) {
            walk(full, found);
        } else if (entry.isFile()) {
            found.push(full);
        }
    }
    return found;
}

/** Bundles de aplicação do dist que podem conter literais visíveis do engine. */
export function bundleFiles(distDir) {
    const files = [];
    const enginesDir = join(distDir, 'engines-dist');
    if (existsSync(enginesDir)) {
        for (const file of walk(enginesDir)) {
            const base = file.split(/[\\/]/).pop() ?? '';
            if (/^engine-.*\.js$/.test(base) && !base.startsWith('engine-vendor-')) {
                files.push(file);
            }
        }
    }

    const consoleAssets = join(distDir, 'assets', '@fleetbase');
    if (existsSync(consoleAssets)) {
        for (const name of readdirSync(consoleAssets)) {
            if (/^console-.*\.js$/.test(name)) {
                files.push(join(consoleAssets, name));
            }
        }
    }

    return files.sort();
}

/**
 * Procura literais e padrões conhecidos em todos os bundles de aplicação do dist.
 * @returns {{files: string[], hits: Array<{file: string, term: string}>}}
 */
export function scanDist(distDir) {
    const files = bundleFiles(distDir);
    const hits = [];
    for (const file of files) {
        const text = readFileSync(file, 'utf8');
        const rel = relative(distDir, file);
        const isFleetopsEngine = rel.includes('@fleetbase/fleetops-engine');
        const terms = isFleetopsEngine ? [...KNOWN_ENGLISH, ...KNOWN_FLEETOPS_ENGLISH] : KNOWN_ENGLISH;
        const patterns = isFleetopsEngine ? [...KNOWN_ENGLISH_PATTERNS, ...KNOWN_FLEETOPS_PATTERNS] : KNOWN_ENGLISH_PATTERNS;
        for (const term of terms) {
            if (text.includes(term)) {
                hits.push({ file: rel, term });
            }
        }
        for (const pattern of patterns) {
            const match = text.match(pattern);
            if (match) {
                hits.push({ file: rel, term: `padrão ${String(pattern)} → ${match[0]}` });
            }
        }
    }
    return { files: files.map((file) => relative(distDir, file)), hits };
}

function main() {
    const distDir = process.argv[2];
    if (!distDir) {
        console.error('Uso: node scripts/check-engine-ptbr.mjs <dist>');
        process.exit(1);
    }

    const root = resolve(distDir);
    if (!existsSync(root)) {
        console.error(`[check-engine-ptbr] dist não encontrado: ${root}`);
        process.exit(1);
    }

    const { files, hits } = scanDist(root);
    if (files.length === 0) {
        console.error('[check-engine-ptbr] nenhum bundle engine-*.js/console-*.js encontrado no dist');
        process.exit(1);
    }

    if (hits.length > 0) {
        console.error(`[check-engine-ptbr] ${hits.length} literal(is) inglês(es) conhecido(s) no bundle:`);
        for (const hit of hits) {
            console.error(`  ${hit.file}: ${JSON.stringify(hit.term)}`);
        }
        process.exit(1);
    }

    console.log(
        `OK check-engine-ptbr: ${files.length} bundles sem ${KNOWN_ENGLISH.length + KNOWN_FLEETOPS_ENGLISH.length} literais e ${KNOWN_ENGLISH_PATTERNS.length + KNOWN_FLEETOPS_PATTERNS.length} padrões ingleses conhecidos.`
    );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main();
}
