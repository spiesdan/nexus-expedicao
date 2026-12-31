import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { KNOWN_ENGLISH, KNOWN_ENGLISH_PATTERNS, bundleFiles, scanDist } from '../../scripts/check-engine-ptbr.mjs';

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

test('o gate falha para os 14 resíduos apontados pelo RQA no head 144bd8e1', () => {
    const dist = fixtureDist();
    try {
        // Trechos minificados equivalentes ao bundle real de 144bd8e1 (B-01).
        const residuals = [
            'const M=["1st","2nd","3rd"]; const x=`Ofereça para ${e} ${1===e?"driver":"drivers"}`:"Offer";',
            'const y=`saves ${this.optimized.saves}`; const z=`${t.free} free ${1===t.free?"driver":"drivers"}`;',
            '"Fechar editor","Editar driver"',
            '"Adicione seus drivers"',
            'return this.isProcessed?"Processed":"Unprocessed"',
            '"Event marked processed."',
            '"Fuel transactions appear here after this provider syncs bills."',
            'line:e=>`${t=Object.keys(e.meta??{}).length} ${"key"}${1===t?"":"s"}`',
            'source:"Provider trip/order reference"',
            'acceptButtonText:"Iniciar upload"',
            'description:"Distribua as paradas uniformemente entre todos os drivers disponíveis."',
            '"Como funciona o aplicativo de driver "',
            '" · Fleet-ops atualiza configurações do navegador"',
            '"Deep link copied."',
            '"Web link copied. It works for 30 minutes."',
        ];
        writeFileSync(dist.engine, residuals.join('\n'));
        const hits = scanDist(dist.root).hits;
        const found = hits.map((hit) => hit.term).join('\n');
        for (const expected of [
            'Ofereça para',
            '"driver":"drivers"',
            '"Offer"',
            '"1st","2nd","3rd"',
            'saves ${',
            ' free ${',
            'Editar driver',
            'Adicione seus drivers',
            '"Processed":"Unprocessed"',
            'Event marked processed.',
            'Fuel transactions appear here',
            'Provider trip/order reference',
            'Iniciar upload',
            'todos os drivers disponíveis',
            'aplicativo de driver',
            'Fleet-ops atualiza',
            'Deep link copied',
            'Web link copied. It works for 30 minutes.',
        ]) {
            assert.ok(found.includes(expected), `gate deve detectar ${JSON.stringify(expected)}`);
        }
        // Padrão específico de `${n} ${"key"}${1===t?"":"s"}` e ordinal `${n}th`.
        assert.ok(hits.some((hit) => hit.term.startsWith('padrão ')));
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

test('a lista cobre os exemplos do TL, os achados RQA/Design e os 14 resíduos de 144bd8e1', () => {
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
        'Ofereça para',
        'Editar driver',
        'Adicione seus drivers',
        'Event marked processed.',
        'Fuel transactions appear here',
        'Provider trip/order reference',
        'Iniciar upload',
        'todos os drivers disponíveis',
        'aplicativo de driver',
        'Fleet-ops atualiza',
        'Deep link copied',
        'Web link copied. It works for 30 minutes.',
    ].forEach((term) => assert.ok(KNOWN_ENGLISH.includes(term), `lista deve conter ${JSON.stringify(term)}`));
    assert.ok(KNOWN_ENGLISH_PATTERNS.length >= 4);
});
