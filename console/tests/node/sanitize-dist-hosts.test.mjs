import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { recomputeIntegrity, sanitizeDistHosts } from '../../scripts/sanitize-dist-hosts.mjs';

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

test('integrity vazio fica intocado e asset ausente reprova', () => {
    const dist = mkdtempSync(join(tmpdir(), 'nexus-sanitize-'));
    try {
        mkdirSync(join(dist, 'assets'));
        writeFileSync(join(dist, 'assets/vendor.js'), 'Fleetbase');
        writeFileSync(
            join(dist, 'index.html'),
            '<link integrity="" rel="stylesheet" href="/assets/vendor.js"><script src="/assets/vendor.js" integrity="sha256-abc"></script>'
        );

        const result = sanitizeDistHosts(dist);
        assert.equal(result.integrity.checked, 1);
        assert.equal(result.integrity.updated, 1);
        const index = readFileSync(join(dist, 'index.html'), 'utf8');
        assert.ok(index.includes('integrity=""'));
        assert.match(index, /integrity="sha256-[A-Za-z0-9+/=]+"/);

        writeFileSync(join(dist, 'index.html'), '<script src="/assets/missing.js" integrity="sha256-abc"></script>');
        assert.throws(() => recomputeIntegrity(dist), /arquivo ausente/);
    } finally {
        rmSync(dist, { recursive: true, force: true });
    }
});
