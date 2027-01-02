import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findForbiddenHosts, recomputeIntegrity, sanitizeDistHosts } from '../../scripts/sanitize-dist-hosts.mjs';
import { verifyIndexIntegrity } from '../../scripts/verify-index-sri.mjs';

const ATTRIBUTION =
    'Derivado de Fleetbase/Fleet-Ops (copyright Fleetbase Pte Ltd. e autores), sob AGPL-3.0-or-later; não afiliado nem endossado pela Fleetbase.';
const COPYRIGHT =
    'Copyright (C) 2026 Nexus Expedição contributors (modificações) e Fleetbase Pte Ltd. e autores dos repositórios upstream (código base).';

function sri(algorithm, text) {
    return `${algorithm}-${createHash(algorithm).update(text).digest('base64')}`;
}

test('sanitize remove hosts hospedados, protege a atribuição legal e recalcula o SRI', () => {
    const dist = mkdtempSync(join(tmpdir(), 'nexus-sanitize-'));
    try {
        mkdirSync(join(dist, 'assets'), { recursive: true });
        const vendor = [
            'const brand = "Fleetbase Console";',
            'const api = "https://api.fleetbase.io/v1";',
            'const asset = "https://flb-assets.s3.amazonaws.com/x.png";',
            `const attribution = "${ATTRIBUTION}";`,
            `const copyright = "${COPYRIGHT}";`,
            `const repeated = "${COPYRIGHT}";`,
        ].join('\n');
        const css = '.a{background:url(https://router.project-osrm.org/x)}';
        writeFileSync(join(dist, 'assets/vendor-old.js'), vendor);
        writeFileSync(join(dist, 'assets/app-old.css'), css);
        writeFileSync(
            join(dist, 'index.html'),
            [
                '<!DOCTYPE html><html><head>',
                `<link rel="stylesheet" href="/assets/app-old.css" integrity="${sri('sha256', css)} ${sri('sha512', css)}">`,
                '</head><body>',
                `<script src="/assets/vendor-old.js" integrity="${sri('sha256', vendor)} ${sri('sha512', vendor)}"></script>`,
                '</body></html>',
            ].join('\n')
        );

        const result = sanitizeDistHosts(dist);

        assert.deepEqual(result.remaining, []);
        assert.equal(result.integrity.checked, 2);
        assert.equal(result.integrity.updated, 2);
        assert.ok(result.replacements >= 3);

        const vendorAfter = readFileSync(join(dist, 'assets/vendor-old.js'), 'utf8');
        const cssAfter = readFileSync(join(dist, 'assets/app-old.css'), 'utf8');
        assert.doesNotMatch(vendorAfter, /api\.fleetbase\.io|flb-assets/);
        assert.doesNotMatch(cssAfter, /project-osrm\.org/);
        assert.match(vendorAfter, /Expedicao Console/);
        assert.ok(vendorAfter.includes(`const attribution = "${ATTRIBUTION}";`));
        assert.ok(vendorAfter.includes(`const copyright = "${COPYRIGHT}";`));
        assert.ok(vendorAfter.includes(`const repeated = "${COPYRIGHT}";`));

        const indexAfter = readFileSync(join(dist, 'index.html'), 'utf8');
        assert.ok(indexAfter.includes(`integrity="${sri('sha256', vendorAfter)} ${sri('sha512', vendorAfter)}"`));
        assert.ok(indexAfter.includes(`integrity="${sri('sha256', cssAfter)} ${sri('sha512', cssAfter)}"`));
        assert.ok(!indexAfter.includes(sri('sha256', vendor)));

        const second = sanitizeDistHosts(dist);
        assert.equal(second.integrity.updated, 0);
        assert.equal(second.filesChanged, 0);
    } finally {
        rmSync(dist, { recursive: true, force: true });
    }
});

test('build com ROOT_URL em prefixo injeta/recalcula o SRI sob /app/expedicao/console/', () => {
    const dist = mkdtempSync(join(tmpdir(), 'nexus-sanitize-prefixo-'));
    try {
        mkdirSync(join(dist, 'assets'), { recursive: true });
        const vendor = 'const marca = "Expedição";';
        writeFileSync(join(dist, 'assets/vendor-prefixo.js'), vendor);
        const prefix = '/app/expedicao/console/';
        writeFileSync(
            join(dist, 'index.html'),
            [
                '<!DOCTYPE html><html><head>',
                `<meta name="nexus-root-url" content="${prefix}" />`,
                `<link rel="stylesheet" href="${prefix}assets/vendor-prefixo.css" integrity="sha256-abc">`,
                `<script src="${prefix}assets/vendor-prefixo.js" integrity="sha256-abc"></script>`,
                `<link rel="stylesheet" href="${prefix}assets/vendor-prefixo.css" integrity="">`,
                `<script src="${prefix}assets/vendor-prefixo.js"></script>`,
                '</head><body></body></html>',
            ].join('\n')
        );
        writeFileSync(join(dist, 'assets/vendor-prefixo.css'), '.a{}');

        const result = recomputeIntegrity(dist);
        assert.equal(result.checked, 4);
        assert.equal(result.updated, 4);
        const index = readFileSync(join(dist, 'index.html'), 'utf8');
        assert.ok(index.includes(`src="${prefix}assets/vendor-prefixo.js" integrity="${sri('sha256', vendor)}"`));
        assert.ok(index.includes(`href="${prefix}assets/vendor-prefixo.css" integrity="${sri('sha256', '.a{}')}"`));
        assert.match(index, /integrity="sha256-[A-Za-z0-9+/=]+ sha512-[A-Za-z0-9+/=]+"/);
        assert.ok(!index.includes('integrity=""'), 'integrity vazio do template é preenchido no build prefixado');
        assert.ok(!index.includes('integrity="sha256-abc"'), 'digest inválido é substituído');
        const again = recomputeIntegrity(dist);
        assert.equal(again.checked, 4);
        assert.equal(again.updated, 0, 'idempotente');
    } finally {
        rmSync(dist, { recursive: true, force: true });
    }
});

test('verify-index-sri exige integrity não vazio e válido em todo asset local sob o rootURL', () => {
    const dist = mkdtempSync(join(tmpdir(), 'nexus-sri-verify-'));
    try {
        mkdirSync(join(dist, 'assets'), { recursive: true });
        const css = '.a{}';
        const js = 'window.x = 1;';
        writeFileSync(join(dist, 'assets/app.css'), css);
        writeFileSync(join(dist, 'assets/app.js'), js);
        const prefix = '/app/expedicao/console/';
        const head = `<meta name="nexus-root-url" content="${prefix}" />`;
        const cssTag = `<link rel="stylesheet" href="${prefix}assets/app.css" integrity="${sri('sha256', css)} ${sri('sha512', css)}">`;
        const jsTag = `<script src="${prefix}assets/app.js" integrity="${sri('sha256', js)} ${sri('sha512', js)}"></script>`;
        writeFileSync(
            join(dist, 'index.html'),
            `${head}\n${cssTag}\n${jsTag}\n<link rel="icon" href="${prefix}favicon.svg">\n<link rel="stylesheet" href="https://cdn.example/x.css">`
        );

        const ok = verifyIndexIntegrity(dist);
        assert.equal(ok.checked, 2);

        writeFileSync(join(dist, 'index.html'), `${head}\n<link rel="stylesheet" href="${prefix}assets/app.css">\n${jsTag}`);
        assert.throws(() => verifyIndexIntegrity(dist), /sem integrity/);

        writeFileSync(join(dist, 'index.html'), `${head}\n<link rel="stylesheet" href="${prefix}assets/app.css" integrity="">\n${jsTag}`);
        assert.throws(() => verifyIndexIntegrity(dist), /sem integrity/);

        writeFileSync(join(dist, 'index.html'), `${head}\n<link rel="stylesheet" href="${prefix}assets/app.css" integrity="sha256-AAAA">\n${jsTag}`);
        assert.throws(() => verifyIndexIntegrity(dist), /não confere/);

        writeFileSync(join(dist, 'index.html'), `${head}\n<link rel="stylesheet" href="/assets/app.css" integrity="${sri('sha256', css)}">\n${jsTag}`);
        assert.throws(() => verifyIndexIntegrity(dist), /fora do rootURL/);
    } finally {
        rmSync(dist, { recursive: true, force: true });
    }
});

test('SRI preenche integrity vazio/ausente, ignora externo e reprova asset ausente/fora do rootURL', () => {
    const dist = mkdtempSync(join(tmpdir(), 'nexus-sanitize-'));
    try {
        mkdirSync(join(dist, 'assets'));
        writeFileSync(join(dist, 'assets/vendor.css'), '.v{}');
        writeFileSync(join(dist, 'assets/vendor.js'), 'Fleetbase');
        writeFileSync(
            join(dist, 'index.html'),
            [
                '<link integrity="" rel="stylesheet" href="/assets/vendor.css">',
                '<script src="/assets/vendor.js" integrity="sha256-abc sha512-def"></script>',
                '<link rel="icon" href="/favicon.svg">',
                '<link rel="stylesheet" href="https://cdn.example/x.css">',
            ].join('\n')
        );

        const result = sanitizeDistHosts(dist);
        assert.equal(result.integrity.checked, 2);
        assert.equal(result.integrity.updated, 2);
        const index = readFileSync(join(dist, 'index.html'), 'utf8');
        const css = readFileSync(join(dist, 'assets/vendor.css'), 'utf8');
        const js = readFileSync(join(dist, 'assets/vendor.js'), 'utf8');
        assert.ok(index.includes(`integrity="${sri('sha256', css)} ${sri('sha512', css)}"`));
        assert.ok(index.includes(`integrity="${sri('sha256', js)} ${sri('sha512', js)}"`));
        assert.ok(!index.includes('integrity=""'));
        assert.ok(index.includes('href="https://cdn.example/x.css"'), 'stylesheet externo não recebe SRI local');
        assert.ok(index.includes('<link rel="icon" href="/favicon.svg">'), 'favicon não é asset SRI');

        writeFileSync(join(dist, 'index.html'), '<script src="/assets/missing.js" integrity="sha256-abc"></script>');
        assert.throws(() => recomputeIntegrity(dist), /arquivo ausente/);

        writeFileSync(
            join(dist, 'index.html'),
            '<meta name="nexus-root-url" content="/app/expedicao/console/" /><script src="/assets/vendor.js"></script>'
        );
        assert.throws(() => recomputeIntegrity(dist), /fora do rootURL/);
    } finally {
        rmSync(dist, { recursive: true, force: true });
    }
});


test('sanitize traduz mensagens de UI de bibliotecas embutidas no vendor', () => {
    const dist = mkdtempSync(join(tmpdir(), 'nexus-sanitize-libs-'));
    try {
        mkdirSync(join(dist, 'assets'), { recursive: true });
        const vendor = [
            'const a = { errors: [{ title: "Adapter Error" }] };',
            'const b = { title: "The backend responded with an error" };',
            'const c = { title: "Invalid Error" };',
            'const d = "Geolocation not supported.";',
            'const e = { zoomInTitle: "Zoom in", zoomOutTitle: "Zoom out", alt: "Marker" };',
        ].join('\n');
        writeFileSync(join(dist, 'assets/vendor-lib.js'), vendor);
        writeFileSync(join(dist, 'index.html'), '<!DOCTYPE html><html><body></body></html>');

        const result = sanitizeDistHosts(dist);
        const after = readFileSync(join(dist, 'assets/vendor-lib.js'), 'utf8');
        assert.ok(result.replacements >= 4);
        assert.match(after, /"Erro do adaptador"/);
        assert.match(after, /"O servidor respondeu com um erro"/);
        assert.match(after, /"Erro inválido"/);
        assert.match(after, /"Geolocalização não suportada\."/);
        assert.match(after, /zoomInTitle: "Ampliar"/);
        assert.match(after, /zoomOutTitle: "Reduzir"/);
        assert.match(after, /alt: "Marcador"/);
        for (const banned of ['Adapter Error', 'The backend responded with an error', 'Invalid Error', 'Geolocation not supported.', 'Zoom in', 'Zoom out', 'Marker']) {
            assert.ok(!after.includes(banned), `não pode sobrar ${banned}`);
        }
    } finally {
        rmSync(dist, { recursive: true, force: true });
    }
});


test('sanitize protege bloco legal oficial e atribuição sem vazar isenção de host', () => {
    const dist = mkdtempSync(join(tmpdir(), 'nexus-sanitize-legal-'));
    try {
        mkdirSync(join(dist, 'assets'), { recursive: true });
        const legalChunk = [
            'define("@fleetbase/ember-ui/components/modals/fleetbase-legal-notice",function(){return {',
            'logo:"https://fleetbase.io/images/filled-icon.png",',
            'licensing:"https://www.fleetbase.io/licensing",',
            'commercial:"https://www.fleetbase.io/licensing/commercial",',
            'source:"https://github.com/fleetbase/fleetbase",',
            'license:"https://github.com/fleetbase/fleetbase/blob/main/LICENSE.md",',
            'text:"Fleetbase Pte. Ltd. — GNU Affero General Public License v3.0"}});',
        ].join('');
        const attributionChunk = 'define("@fleetbase/ember-ui/components/fleetbase-attribution",function(){return {text:"Powered by Fleetbase",url:"https://www.fleetbase.io"}});';
        const outside = 'define("other",function(){return "https://leak.fleetbase.io/outside";});';
        const outsideOfficial = 'define("copy",function(){return "https://www.fleetbase.io/licensing";});';
        writeFileSync(join(dist, 'assets/vendor-old.js'), legalChunk + attributionChunk + outside + outsideOfficial);
        writeFileSync(join(dist, 'index.html'), '<!DOCTYPE html><html><body></body></html>');

        const result = sanitizeDistHosts(dist);
        const after = readFileSync(join(dist, 'assets/vendor-old.js'), 'utf8');
        assert.deepEqual(result.remaining, []);
        // O bloco legal preserva o texto e os 4 links oficiais, mas NÃO isenta host fora deles.
        for (const url of [
            'https://www.fleetbase.io/licensing',
            'https://www.fleetbase.io/licensing/commercial',
            'https://github.com/fleetbase/fleetbase',
            'https://github.com/fleetbase/fleetbase/blob/main/LICENSE.md',
            'Fleetbase Pte. Ltd. — GNU Affero General Public License v3.0',
        ]) {
            assert.ok(after.includes(url), `deve preservar literal legal oficial: ${url}`);
        }
        assert.ok(after.includes('logo:"https://expedicao.invalid/images/filled-icon.png"'), 'ícone remoto dentro do bloco legal NÃO pode ser isento: deve ser sanitizado');
        assert.ok(!after.includes('fleetbase.io/images/filled-icon.png'), 'ícone remoto não pode sobreviver no bloco legal');
        assert.ok(after.includes('Powered by Fleetbase'), 'crédito de atribuição deve preservar Fleetbase');
        assert.ok(!after.includes('https://www.fleetbase.io"'), 'host fora do bloco legal não pode ser isento');
        assert.ok(after.includes('https://expedicao.invalid/outside'), 'fleetbase.io fora do bloco legal deve ser sanitizado');
        assert.ok(after.includes('https://expedicao.invalid/licensing'), 'link oficial fora do bloco legal também deve ser sanitizado');
        assert.ok(after.includes('url:"https://expedicao.invalid"'), 'link de atribuição fora do bloco legal deve ser sanitizado');
        // Só os 2 links oficiais com host fleetbase.io permanecem; os 2 links oficiais github não usam esse host.
        assert.equal((after.match(/fleetbase\.io/g) || []).length, 2, 'isenção de host estrita aos links oficiais dentro do bloco legal');
        assert.ok(!after.includes('https://fleetbase.io/images/filled-icon.png'));
        assert.deepEqual(findForbiddenHosts(dist), [], 'verify-dist-hosts isenta só os links oficiais dentro do bloco legal');
        writeFileSync(join(dist, 'assets/leak.js'), 'fetch("https://api.fleetbase.io/v1");');
        const leaked = findForbiddenHosts(dist);
        assert.equal(leaked.length, 1, 'host proibido fora do bloco legal reprova');
        assert.match(leaked[0], /^assets\/leak\.js ::/);
    } finally {
        rmSync(dist, { recursive: true, force: true });
    }
});
