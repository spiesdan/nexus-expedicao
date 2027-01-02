#!/usr/bin/env node
/* Modificado/adicionado pela Expedição Nexus em 2026-12-30 (ver MODIFICATIONS.md). */
// P3.0: remove defaults hospedados herdados das dependências Ember/engines
// (@fleetbase/ember-core, ember-ui, fleetops/storefront-engine etc.) que ficam
// embutidos no bundle de produção: URLs de flb-assets/S3 Fleetbase, API/registry
// Fleetbase e o roteador público OSRM. Roda sobre o `dist` depois do build e
// antes da precompressão; falha se sobrar qualquer host proibido.
//
// P3.0.3: (1) recalcula os `integrity` (SRI) de dist/index.html depois de
// reescrever vendor/chunks/console — o build gera os hashes antes desta passagem
// e o Chromium recusava os scripts com "Failed to find a valid digest in the
// 'integrity' attribute"; (2) protege a atribuição/copyright aprovados (que
// citam "Fleetbase" por nome) da troca geral de marca `\bFleetbase\b`.
//
// Uso:
//   node scripts/sanitize-dist-hosts.mjs <dist>

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative, resolve, sep } from 'node:path';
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
    // P3.2/B-03 (RQA/QA 32ffc3f5): mensagens de UI em inglês embutidas em libs upstream
    // (Ember Data / Leaflet) que aparecem no vendor do console.
    [/"Adapter Error"/g, '"Erro do adaptador"'],
    [/"The backend responded with an error"/g, '"O servidor respondeu com um erro"'],
    [/"Invalid Error"/g, '"Erro inválido"'],
    [/"Geolocation not supported\."/g, '"Geolocalização não suportada."'],
    [/"Geolocation error: "/g, '"Erro de geolocalização: "'],
    // QA pós-6403c4c9: títulos/alt padrão do Leaflet embutido no vendor.
    [/"Zoom in"/g, '"Ampliar"'],
    [/"Zoom out"/g, '"Reduzir"'],
    [/"Marker"/g, '"Marcador"'],
];

// Frases legais aprovadas (AC-08) que citam o fornecedor por nome. A troca geral
// `\bFleetbase\b -> Expedicao` não pode atingi-las; o mask/unmask abaixo as
// preserva byte a byte em qualquer arquivo do dist.
export const LEGAL_PROTECTED = [
    'Derivado de Fleetbase/Fleet-Ops (copyright Fleetbase Pte Ltd. e autores), sob AGPL-3.0-or-later; não afiliado nem endossado pela Fleetbase.',
    'Fleetbase/Fleet-Ops',
    'Fleetbase Pte Ltd.',
    'pela Fleetbase.',
];

/** Os únicos 4 links oficiais cuja URL (host fleetbase.io ou github.com/fleetbase) é preservada. */
export const OFFICIAL_LEGAL_LINKS = [
    'https://www.fleetbase.io/licensing',
    'https://www.fleetbase.io/licensing/commercial',
    'https://github.com/fleetbase/fleetbase',
    'https://github.com/fleetbase/fleetbase/blob/main/LICENSE.md',
];

const LEGAL_PLACEHOLDER = (index) => `__NEXUS_LEGAL_KEEP_${index}__`;
const LEGAL_BLOCK_TOKEN = (index) => `__NEXUS_LEGAL_BLOCK_${index}__`;

// CTO 31/12 + reforço 31/12: o bloco legal do ember-ui e o crédito de atribuição ficam no
// literal upstream em inglês, protegidos do brand swap. A isenção de host é estrita aos 4
// links oficiais (OFFICIAL_LEGAL_LINKS): qualquer outro fleetbase.io — inclusive dentro do
// bloco legal (ex.: ícone remoto) — é sanitizado e qualquer sobra reprova o scan final.
function sanitizeLegalNotice(raw) {
    let chunk = raw;
    const kept = [];
    for (const [index, url] of OFFICIAL_LEGAL_LINKS.entries()) {
        if (!chunk.includes(url)) {
            continue;
        }
        const token = `__NEXUS_OFFICIAL_LINK_${index}__`;
        kept.push([token, url]);
        chunk = chunk.split(url).join(token);
    }
    for (const [pattern, hostReplacement] of REPLACEMENTS) {
        if (pattern.source === '\\bFleetbase\\b') {
            continue;
        }
        chunk = chunk.replace(pattern, () => hostReplacement);
    }
    for (const [token, url] of kept) {
        chunk = chunk.split(token).join(url);
    }
    return chunk;
}

function sanitizeAttribution(raw) {
    let chunk = maskLegalText(raw);
    for (const [pattern, hostReplacement] of REPLACEMENTS) {
        if (pattern.source === '\\bFleetbase\\b') {
            continue;
        }
        chunk = chunk.replace(pattern, () => hostReplacement);
    }
    return unmaskLegalText(chunk);
}

function protectLegalModules(text) {
    if (!text.includes('fleetbase-legal-notice') && !text.includes('fleetbase-attribution')) {
        return { text, restore: (value) => value, maskForScan: (value) => value };
    }
    const starts = [];
    const re = /\bdefine\("/g;
    let match;
    while ((match = re.exec(text)) !== null) {
        starts.push(match.index);
    }
    const tokens = [];
    let out = '';
    let cursor = 0;
    starts.forEach((start, index) => {
        const end = index + 1 < starts.length ? starts[index + 1] : text.length;
        const head = text.slice(start, Math.min(start + 240, end));
        if (!/fleetbase-(?:legal-notice|attribution)/.test(head)) {
            return;
        }
        const raw = text.slice(start, end);
        const isLegalNotice = head.includes('fleetbase-legal-notice');
        const sanitized = isLegalNotice ? sanitizeLegalNotice(raw) : sanitizeAttribution(raw);
        const token = LEGAL_BLOCK_TOKEN(tokens.length);
        out += text.slice(cursor, start) + token;
        tokens.push({ token, raw, sanitized, isLegalNotice });
        cursor = end;
    });
    if (tokens.length === 0) {
        return { text, restore: (value) => value, maskForScan: (value) => value };
    }
    out += text.slice(cursor);
    const restore = (value) => {
        let next = value;
        for (const entry of tokens) {
            next = next.split(entry.token).join(entry.sanitized);
        }
        return next;
    };
    const maskForScan = (value) => {
        let next = value;
        for (const entry of tokens) {
            if (entry.isLegalNotice) {
                // Mantém o texto legal no scan (qualquer host fora dos 4 links reprova);
                // remove apenas as URLs oficiais permitidas.
                let scanChunk = entry.sanitized;
                for (const url of OFFICIAL_LEGAL_LINKS) {
                    scanChunk = scanChunk.split(url).join('');
                }
                next = next.split(entry.sanitized).join(scanChunk);
            } else {
                next = next.split(entry.sanitized).join('');
            }
        }
        return next;
    };
    return { text: out, restore, maskForScan };
}

function maskLegalText(text) {
    let next = text;
    for (let index = 0; index < LEGAL_PROTECTED.length; index += 1) {
        const phrase = LEGAL_PROTECTED[index];
        if (!next.includes(phrase)) {
            continue;
        }
        next = next.split(phrase).join(LEGAL_PLACEHOLDER(index));
    }
    return next;
}

function unmaskLegalText(text) {
    let next = text;
    for (let index = 0; index < LEGAL_PROTECTED.length; index += 1) {
        next = next.split(LEGAL_PLACEHOLDER(index)).join(LEGAL_PROTECTED[index]);
    }
    return next;
}

const FORBIDDEN = /flb-assets|api\.fleetbase\.io|registry\.fleetbase\.io|project-osrm\.org|fleetbase\.io|updates\/status|ember_simple_auth-session/i;

function walk(dir) {
    if (!existsSync(dir)) return [];
    return readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && TEXT_EXTENSIONS.has(extname(entry.name).toLowerCase()))
        .map((entry) => join(entry.parentPath, entry.name));
}

export const SRI_ALGORITHMS = ['sha256', 'sha384', 'sha512'];

function sriDigest(file, algorithms) {
    const content = readFileSync(file);
    return algorithms.map((algorithm) => `${algorithm}-${createHash(algorithm).update(content).digest('base64')}`).join(' ');
}

function parseAttributes(tag) {
    const attributes = {};
    const attribute = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*"([^"]*)"/g;
    let match;
    while ((match = attribute.exec(tag))) {
        attributes[match[1].toLowerCase()] = match[2];
    }
    return attributes;
}

/**
 * Prefixo público do build (ex.: `/app/expedicao/console/`) lido do
 * `<meta name="nexus-root-url" content="...">`; aceita `<base href>` como
 * fallback de builds antigos. Sem prefixo (`/`) devolve ''.
 */
export function rootPathFromHtml(html) {
    const meta = html.match(/<meta\s+name="nexus-root-url"\s+content="([^"]*)"/i);
    const base = html.match(/<base\s+href="([^"]*)"/i);
    const raw = (meta && meta[1]) || (base && base[1]) || '';
    if (!raw || raw === '/') {
        return '';
    }
    if (!raw.startsWith('/') || raw.includes('..') || raw.includes('//')) {
        throw new Error(`index.html: rootURL inválido para SRI: ${raw}`);
    }
    return raw.replace(/^\/+|\/+$/g, '');
}

/**
 * Injeta/recalcula os `integrity` (sha256 + sha512, ou os algoritmos já
 * declarados) de TODO `<script src>` e `<link rel="stylesheet" href>` local
 * em dist/index.html com o conteúdo final dos arquivos (depois do sanitize).
 *
 * PR-Z: com ROOT_URL em prefixo o `ember-cli-sri` não acha os arquivos
 * (`/app/expedicao/console/assets/...` não existe no dist), então este passo é
 * quem garante o SRI: preenche `integrity=""`/ausente, troca o digest quando o
 * conteúdo mudou, rejeita asset local fora do rootURL e asset ausente.
 *
 * @returns {{checked: number, updated: number}}
 */
export function recomputeIntegrity(dist) {
    dist = resolve(dist);
    const indexPath = join(dist, 'index.html');
    const html = readFileSync(indexPath, 'utf8');
    const rootPath = rootPathFromHtml(html);
    let checked = 0;
    let updated = 0;

    const resolveLocalAsset = (rawUrl) => {
        const cleanUrl = rawUrl.replace(/[?#].*$/, '');
        let urlPath;
        try {
            urlPath = decodeURIComponent(cleanUrl);
        } catch {
            urlPath = cleanUrl;
        }
        let relPath = urlPath.startsWith('/') ? urlPath.slice(1) : urlPath;
        if (urlPath.startsWith('/')) {
            if (rootPath) {
                if (relPath === rootPath) {
                    relPath = '';
                } else if (relPath.startsWith(`${rootPath}/`)) {
                    relPath = relPath.slice(rootPath.length + 1);
                } else {
                    throw new Error(`index.html: asset local fora do rootURL /${rootPath}/: ${rawUrl}`);
                }
            }
            const filePath = join(dist, relPath);
            if (filePath !== dist && !filePath.startsWith(dist + sep)) {
                throw new Error(`index.html: integrity para caminho fora do dist: ${rawUrl}`);
            }
            return filePath;
        }
        const filePath = resolve(dist, urlPath);
        if (filePath !== dist && !filePath.startsWith(dist + sep)) {
            throw new Error(`index.html: integrity para caminho fora do dist: ${rawUrl}`);
        }
        return filePath;
    };

    const next = html.replace(/<(script|link)\b[^>]*>/gi, (tag, tagName) => {
        const attributes = parseAttributes(tag);
        const isScript = tagName.toLowerCase() === 'script' && attributes.src !== undefined;
        const isStylesheet = tagName.toLowerCase() === 'link' && /(?:^|\s)stylesheet(?:\s|$)/i.test(attributes.rel || '') && attributes.href !== undefined;
        const rawUrl = isScript ? attributes.src : isStylesheet ? attributes.href : undefined;
        if (!rawUrl || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(rawUrl)) {
            return tag;
        }
        const filePath = resolveLocalAsset(rawUrl);
        if (!existsSync(filePath) || !statSync(filePath).isFile()) {
            throw new Error(`index.html: integrity aponta para arquivo ausente no dist: ${rawUrl}`);
        }
        checked += 1;
        const declared = (attributes.integrity || '')
            .trim()
            .split(/\s+/)
            .map((token) => token.split('-', 1)[0].toLowerCase())
            .filter((algorithm) => SRI_ALGORITHMS.includes(algorithm));
        const algorithms = declared.length ? [...new Set(declared)] : ['sha256', 'sha512'];
        const value = sriDigest(filePath, algorithms);
        if (attributes.integrity !== undefined && value === attributes.integrity.trim()) {
            return tag;
        }
        updated += 1;
        if (attributes.integrity !== undefined) {
            return tag.replace(/(\bintegrity\s*=\s*")([^"]*)(")/i, (_all, start, _previous, end) => `${start}${value}${end}`);
        }
        return tag.replace(/\s*(\/?)>$/, (_all, slash) => ` integrity="${value}"${slash ? ' /' : ''}>`);
    });

    // Fail-closed: todo script/stylesheet local do index precisa de integrity não vazio.
    for (const match of next.matchAll(/<(script|link)\b[^>]*>/gi)) {
        const tag = match[0];
        const attributes = parseAttributes(tag);
        const relevant = (match[1].toLowerCase() === 'script' && attributes.src !== undefined) || (/(?:^|\s)stylesheet(?:\s|$)/i.test(attributes.rel || '') && attributes.href !== undefined);
        if (!relevant) {
            continue;
        }
        const url = match[1].toLowerCase() === 'script' ? attributes.src : attributes.href;
        if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url || '')) {
            continue;
        }
        if (!(attributes.integrity || '').trim()) {
            throw new Error(`index.html: asset local sem integrity: ${tag.slice(0, 160)}`);
        }
    }

    if (next !== html) {
        writeFileSync(indexPath, next);
    }

    return { checked, updated };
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
        const protectedModules = protectLegalModules(original);
        let next = maskLegalText(protectedModules.text);
        for (const [pattern, replacement] of REPLACEMENTS) {
            next = next.replace(pattern, () => {
                replacements += 1;
                return replacement;
            });
        }
        next = unmaskLegalText(next);
        next = protectedModules.restore(next);
        if (next !== original) {
            writeFileSync(file, next);
            filesChanged += 1;
        }
        const scanText = protectedModules.maskForScan(next);
        const match = scanText.match(FORBIDDEN);
        if (match) {
            const idx = match.index;
            const excerpt = scanText.slice(Math.max(0, idx - 60), idx + 120).replace(/\s+/g, ' ');
            remaining.push(`${relative(dist, file)} :: ...${excerpt}...`);
        }
    }

    const integrity = recomputeIntegrity(dist);

    return { filesChanged, replacements, remaining, integrity };
}

/**
 * Varredura somente-leitura do dist: devolve os trechos com hosts proibidos
 * remanescentes usando as MESMAS isenções estritas do sanitize (bloco legal
 * oficial com os 4 links permitidos e crédito de atribuição). Usada pelo job
 * `console` no lugar do grep ingênuo, que acusava os links legais oficiais
 * (`https://www.fleetbase.io/licensing[/commercial]`) preservados no bundle.
 *
 * @returns {string[]} trechos (arquivo :: ...contexto...) com host proibido
 */
export function findForbiddenHosts(dist) {
    dist = resolve(dist);
    if (!existsSync(join(dist, 'index.html'))) {
        throw new Error(`${dist} is not a console build: it has no index.html`);
    }

    const remaining = [];
    for (const file of walk(dist)) {
        const original = readFileSync(file, 'utf8');
        const protectedModules = protectLegalModules(original);
        const restored = protectedModules.restore(maskLegalText(protectedModules.text));
        const scanText = protectedModules.maskForScan(restored);
        const match = scanText.match(FORBIDDEN);
        if (match) {
            const idx = match.index;
            const excerpt = scanText.slice(Math.max(0, idx - 60), idx + 120).replace(/\s+/g, ' ');
            remaining.push(`${relative(dist, file)} :: ...${excerpt}...`);
        }
    }
    return remaining;
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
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
        if (result.integrity.checked === 0) {
            console.error('sanitize-dist-hosts FALHOU: nenhum asset local (script/stylesheet) com integrity no index.html');
            process.exit(1);
        }
        console.log(
            `sanitize-dist-hosts OK: ${result.filesChanged} arquivo(s), ${result.replacements} ocorrência(s) removida(s), ${result.integrity.updated} integrity atualizado(s) de ${result.integrity.checked}`
        );
    } catch (error) {
        console.error(`sanitize-dist-hosts FALHOU: ${error.message}`);
        process.exit(1);
    }
}
