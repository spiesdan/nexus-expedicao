#!/usr/bin/env node
/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P3.2, ver MODIFICATIONS.md). */
// Gate V-02: falha se um literal inglês conhecido do fleetops-engine (ou resíduo
// de tradução errada) sobreviver no bundle de produção do console. O patch
// versionado do pacote 0.8.1 (console/patches/@fleetbase__fleetops-engine@0.8.1.patch)
// traduz os .hbs/.js do engine; este gate impede regressão no dist.
//
// Varre bundles de aplicação (engine-*.js de cada engine, sem engine-vendor-*,
// console-*.js) e o vendor principal (assets/vendor-*.js) onde vive o chrome do
// @fleetbase/ember-ui. B-03 (Design/QA/RQA): o vendor também tem literais
// hardcoded visíveis; não é só catálogo en-us.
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
    // B-03 / glossário oficial (Design UX 31/12): famílias visíveis em inglês
    '"Dispatched"',
    'Navigator app',
    'Fall Back to Google',
    'Bill to',
    'Bed Length',
    'Body Type',
    'Step-deck',
    'Review unmatched',
    'Avaliação incomparável',
    'Offering it dispatches the order.',
    'No times yet',
    'The first driver to accept gets it.',
    'You choose the driver.',
    'No drivers yet. Add them under Resources, Drivers.',
    'Set the first stop to see who is close.',
    'Create and dispatch',
    'No order matches.',
    'The orders could not be loaded.',
    'No report was provided.',
    'No customer yet',
    'Our own fleet',
    'Provider identity is locked',
    'No drivers match your search',
    'No location from the driver yet',
    'No driver yet',
    'No vehicles yet',
    'The order stays as it was.',
    'No changes yet',
    'Fits best as the next stop',
    'No load limit set for this vehicle',
    'No address was found there',
    'No carrier is connected yet',
    'They drive on the map',
    'Track Order',
    'Company tracking',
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
    // B-03 / glossário: Navigator/Orchestrator visíveis e o chip "N active"
    /\bNavigator\b/,
    /\bOrchestrator\b/,
    /\b\d+ active\b/,
];

/**
 * B-03: literais visíveis em inglês no bundle do console (shim do ledger e
 * telas do console). Restrito ao console-*.js; outros engines têm seus próprios
 * catálogos e não entram nesta família.
 */
export const KNOWN_CONSOLE_ENGLISH = [
    '"Invoice"',
    '"Invoices"',
    'title:"Invoice"',
    'title:"Invoices"',
    '"Taler Refund"',
];

/**
 * B-03: chrome hardcoded do @fleetbase/ember-ui (assets/vendor-*.js). O vendor
 * é patchado via pnpm (console/patches/@fleetbase__ember-ui@0.5.0.patch); estas
 * famílias garantem que o chrome traduzido não regrida para inglês.
 */
export const KNOWN_VENDOR_ENGLISH = [
    'All records',
    'Advanced · AND/OR',
    'More actions',
    'Click to copy',
    'Jump to a ',
    'Comments did not load',
    'The rest is fine',
    'Find a setting',
    'No comments yet',
    'Write down what your team should know',
    'No setting matches',
    'Open as tab',
    'Open as its own',
    'Open in a new tab',
    'No records found',
    "Couldn't load these records",
    'No records match these filters',
    'Open chat inbox',
    'Loading conversations',
    'Nothing matches',
    'Search Fleetbase',
    'Fleetbase Documentation',
    'Open Fleetbase documentation',
    'Untitled',
    'Needs attention',
    'More tabs',
    'New tab',
    'Previous page',
    'Next page',
    'Clear selection',
    'Clear all',
    'This page could not open here',
    'is a map page',
    'Map pages use the map behind the windows',
    'Snap this window',
    'Drop to fill the screen',
    'Keyboard shortcuts',
    'No shortcuts match',
    'Press ?',
];

export const KNOWN_VENDOR_PATTERNS = [
    /\bpinned (?:left|right)\b/,
    /\bcolumns · \d+ hidden\b/,
    /\b\d+–\d+ of \d+\b/,
    /\b\d+ results\b/,
];

/**
 * Remove o catálogo de traduções em `e.default=[["ar-ae",…]]` do vendor antes da
 * varredura de chrome hardcoded: o en-us é fallback interno e não é renderizado.
 * Mantém o restante do bundle (componentes/hardcoded) para o gate.
 */
export function stripTranslationCatalogs(text) {
    const match = /=\[\[["']ar-ae["']/.exec(text);
    if (!match) {
        return text;
    }
    const start = match.index + 1;
    let depth = 0;
    let quote = null;
    for (let i = start; i < text.length; i += 1) {
        const ch = text[i];
        if (quote) {
            if (ch === '\\') {
                i += 1;
            } else if (ch === quote) {
                quote = null;
            }
            continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') {
            quote = ch;
        } else if (ch === '[') {
            depth += 1;
        } else if (ch === ']') {
            depth -= 1;
            if (depth === 0) {
                return text.slice(0, start) + text.slice(i + 1);
            }
        }
    }
    return text;
}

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

    const assetsDir = join(distDir, 'assets');
    if (existsSync(assetsDir)) {
        for (const name of readdirSync(assetsDir)) {
            if (/^vendor-.*\.js$/.test(name)) {
                files.push(join(assetsDir, name));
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
        const rel = relative(distDir, file);
        const isFleetopsEngine = rel.includes('@fleetbase/fleetops-engine');
        const norm = rel.replace(/\\/g, '/');
        const isConsole = norm.startsWith('assets/@fleetbase/console-') && norm.endsWith('.js');
        const isVendor = norm.startsWith('assets/vendor-') && norm.endsWith('.js');
        const rawText = readFileSync(file, 'utf8');
        const text = isVendor ? stripTranslationCatalogs(rawText) : rawText;
        const terms = isVendor
            ? KNOWN_VENDOR_ENGLISH
            : [...KNOWN_ENGLISH, ...(isFleetopsEngine ? KNOWN_FLEETOPS_ENGLISH : []), ...(isConsole ? KNOWN_CONSOLE_ENGLISH : [])];
        const patterns = isVendor
            ? KNOWN_VENDOR_PATTERNS
            : [...KNOWN_ENGLISH_PATTERNS, ...(isFleetopsEngine ? KNOWN_FLEETOPS_PATTERNS : [])];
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
        console.error('[check-engine-ptbr] nenhum bundle engine-*.js/console-*.js/vendor-*.js encontrado no dist');
        process.exit(1);
    }

    if (hits.length > 0) {
        console.error(`[check-engine-ptbr] ${hits.length} literal(is) inglês(es) conhecido(s) no bundle:`);
        for (const hit of hits) {
            console.error(`  ${hit.file}: ${JSON.stringify(hit.term)}`);
        }
        process.exit(1);
    }

    const totalTerms = KNOWN_ENGLISH.length + KNOWN_FLEETOPS_ENGLISH.length + KNOWN_CONSOLE_ENGLISH.length + KNOWN_VENDOR_ENGLISH.length;
    const totalPatterns = KNOWN_ENGLISH_PATTERNS.length + KNOWN_FLEETOPS_PATTERNS.length + KNOWN_VENDOR_PATTERNS.length;
    console.log(
        `OK check-engine-ptbr: ${files.length} bundles sem ${totalTerms} literais e ${totalPatterns} padrões ingleses conhecidos.`
    );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main();
}
