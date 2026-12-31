import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { KNOWN_ENGLISH, bundleFiles, scanDist } from '../../scripts/check-engine-ptbr.mjs';

function fixtureDist() {
    const root = mkdtempSync(join(tmpdir(), 'nexus-engine-ptbr-'));
    const assets = join(root, 'engines-dist', '@fleetbase', 'fleetops-engine', 'assets');
    const consoleDir = join(root, 'assets', '@fleetbase');
    mkdirSync(assets, { recursive: true });
    mkdirSync(consoleDir, { recursive: true });
    return {
        root,
        engine: join(assets, 'engine-abc123.js'),
        vendor: join(assets, 'engine-vendor-abc123.js'),
        console: join(consoleDir, 'console-abc123.js'),
        cleanup: () => rmSync(root, { recursive: true, force: true }),
    };
}

test('o gate falha quando um literal inglês conhecido sobra no bundle do engine', () => {
    const dist = fixtureDist();
    try {
        writeFileSync(dist.engine, 'export const x = "Not on a manifest.";');
        writeFileSync(dist.console, 'export const ok = "Tudo em português";');
        const result = scanDist(dist.root);
        assert.deepEqual(result.files.length, 2);
        assert.ok(result.hits.some((hit) => hit.term === 'Not on a manifest.' && hit.file.endsWith('engine-abc123.js')));
    } finally {
        dist.cleanup();
    }
});

test('o gate falha para resíduo RQA/D-02-D-03 no engine e no console', () => {
    const dist = fixtureDist();
    try {
        writeFileSync(dist.engine, 'const a = "Custom field"; const b = "Fleetbase_Order_Import_Template";');
        writeFileSync(dist.console, 'const c = "Notification settings successfully saved.";');
        const terms = scanDist(dist.root).hits.map((hit) => hit.term);
        assert.ok(terms.includes('Custom field'));
        assert.ok(terms.includes('Fleetbase_Order_Import_Template'));
        assert.ok(terms.includes('Notification settings successfully saved.'));
    } finally {
        dist.cleanup();
    }
});

test('o gate passa com bundle traduzido e ignora engine-vendor', () => {
    const dist = fixtureDist();
    try {
        writeFileSync(dist.engine, 'const a = "Nada de inglês por aqui";');
        writeFileSync(dist.console, 'const b = "Tudo certo";');
        writeFileSync(dist.vendor, 'const c = "Not on a manifest.";');
        assert.deepEqual(bundleFiles(dist.root).length, 2);
        assert.deepEqual(scanDist(dist.root).hits, []);
    } finally {
        dist.cleanup();
    }
});

test('a lista cobre os exemplos do TL e os achados RQA/Design', () => {
    [
        'Not on a manifest.',
        'What happened',
        'What went wrong',
        'Edit customer',
        'Drag to reorder stops',
        'Dispatch or update the order to create activity',
        'Try adjusting your filters',
        'Notification settings successfully saved.',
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
        'Fleetbase_Order_Import_Template',
        'Live Fleet Map',
    ].forEach((term) => assert.ok(KNOWN_ENGLISH.includes(term), `lista deve conter ${JSON.stringify(term)}`));
});
