import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { KNOWN_CONSOLE_ENGLISH, KNOWN_ENGLISH, KNOWN_ENGLISH_PATTERNS, KNOWN_FLEETOPS_ENGLISH, KNOWN_FLEETOPS_PATTERNS, KNOWN_VENDOR_ENGLISH, KNOWN_VENDOR_PATTERNS, bundleFiles, scanDist } from '../../scripts/check-engine-ptbr.mjs';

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
        mainVendor: join(root, 'assets', 'vendor-abc123.js'),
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

test('o gate falha para as famílias B-02 do parecer Design/RQA no fleetops-engine', () => {
    const dist = fixtureDist();
    try {
        const b02 = [
            'const preview=["isCompleted"],"Concluído",[52,[30,0,["isCancelled"]],"Cancelled",[52,[30,0,["preview","ready"]],"Ready","Needs info"]];',
            'return "synchronizing"===this.status?"Syncing":"error"===this.status?"Needs attention":"Configured";',
            'const x={sandbox:"Sandbox / test account",prod:"Production",accept:"Run Test"}; const y="Testing provider credentials..."; const z="Sync job";',
            'const m={environment:"Environment",host:"Host",auth_type:"Authentication"};',
            't=[this.universe._createMenuItem("Routes",null,{}),this.universe._createMenuItem("Places",null,{}),this.universe._createMenuItem("Positions",null,{})];',
            'const g={"geofence.entered":"Entered","geofence.exited":"Exited","geofence.dwelled":"Dwelled"};',
            'const d=["Length","Width","Height"]; const l=["Na hora certa","Late"]; const n="None"; const p={published:"Published",active:"Published"}; const s="Synced";',
            'const f=["Book","Unattached","Requested dates "," Border Color","Latitude, longitude","Unnamed resource","Someone","Resource","Maintenance","Attached asset"];',
            'const q="Envie para uma operadora"; const r=`Livros sozinhos até 10`; const h="HEC substituto";',
        ];
        writeFileSync(dist.engine, b02.join('\n'));
        const hits = scanDist(dist.root).hits;
        const found = hits.map((hit) => hit.term).join('\n');
        for (const term of [
            '"Cancelled"', '"Ready"', '"Needs info"', '"Syncing"', '"Needs attention"', '"Configured"',
            '"Run Test"', '"Testing provider credentials..."', '"Sandbox / test account"', '"Production"', '"Sync job"',
            '"Environment"', '"Host"', '"Authentication"', '"Routes"', '"Places"', '"Positions"',
            '"Entered"', '"Exited"', '"Dwelled"', '"Length"', '"Width"', '"Height"', '"Late"', '"None"',
            '"Published"', '"Synced"', '"Book"', '"Unattached"', '"Requested dates "', '" Border Color"',
            '"Latitude, longitude"', '"Unnamed resource"', '"Someone"', '"Resource"', '"Maintenance"', '"Attached asset"',
        ]) {
            assert.ok(found.includes(term), `gate deve detectar ${term}`);
        }
        assert.ok(hits.some((hit) => hit.term === 'padrão /\\boperadoras?\\b/ → operadora'));
        assert.ok(hits.some((hit) => hit.term === 'padrão /\\bLivros?\\b/ → Livros'));
        assert.ok(hits.some((hit) => hit.term === 'padrão /\\bHEC\\b/ → HEC'));
    } finally {
        dist.cleanup();
    }
});

test('as famílias B-02 só são cobradas no bundle do fleetops-engine', () => {
    const dist = fixtureDist();
    try {
        const ledgerDir = join(dist.root, 'engines-dist', '@fleetbase', 'ledger-engine', 'assets');
        mkdirSync(ledgerDir, { recursive: true });
        writeFileSync(join(ledgerDir, 'engine-ledger.js'), 'const x="Cancelled"; const y="Ready"; const z="None";');
        writeFileSync(dist.engine, 'const a = "Tudo em português";');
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
    assert.ok(KNOWN_FLEETOPS_ENGLISH.length >= 37);
    assert.ok(KNOWN_FLEETOPS_PATTERNS.length >= 3);
    assert.ok(KNOWN_VENDOR_ENGLISH.length >= 30);
    assert.ok(KNOWN_VENDOR_PATTERNS.length >= 4);
    assert.ok(KNOWN_CONSOLE_ENGLISH.includes('"Invoice"'));
    ['All records', 'Click to copy', 'Comments did not load', 'Find a setting', 'More actions', 'New tab'].forEach((term) => assert.ok(KNOWN_VENDOR_ENGLISH.includes(term), `lista vendor deve conter ${term}`));
    ['\"Dispatched\"', 'Navigator app', 'Fall Back to Google', 'Bill to', 'Bed Length', 'Body Type', 'Review unmatched'].forEach((term) => assert.ok(KNOWN_FLEETOPS_ENGLISH.includes(term), `lista B-03 deve conter ${term}`));
    ['"Cancelled"', '"Needs info"', '"Run Test"', '"Routes"', '"Entered"', '"Length"', '"Late"', '"Book"', '" Border Color"'].forEach((term) => assert.ok(KNOWN_FLEETOPS_ENGLISH.includes(term), `lista B-02 deve conter ${term}`));
});


test('o gate falha para B-03 no vendor, console e engine', () => {
    const dist = fixtureDist();
    try {
        writeFileSync(
            dist.mainVendor,
            'const a="All records"; const b=`${r} pinned left`; const c=`21 columns · 9 hidden`; const d="Advanced · AND/OR"; const e="More actions"; const f="Click to copy"; const g="Jump to a page"; const h="Comments did not load. The rest is fine."; const i="Find a setting"; const j="1–3 of 3";'
        );
        writeFileSync(dist.console, 'registerMenuItem("fleet-ops:component:order:details", {title:"Invoice"}); const x="Invoices";');
        writeFileSync(dist.engine, 'const a="Dispatched"; const b="pelo Orchestrator"; const c="1 active"; const d="Navigator app";');
        const hits = scanDist(dist.root).hits;
        const found = hits.map((hit) => hit.term).join('\n');
        for (const term of ['All records', 'Advanced · AND/OR', 'More actions', 'Click to copy', 'Jump to a ', 'Comments did not load', 'Find a setting', 'Invoices']) {
            assert.ok(found.includes(term), `gate deve detectar ${JSON.stringify(term)}`);
        }
        assert.ok(found.includes('padrão /\\bpinned (?:left|right)\\b/'), 'gate deve detectar pinned left');
        assert.ok(found.includes('padrão /\\bcolumns · \\d+ hidden\\b/'), 'gate deve detectar columns hidden');
        assert.ok(found.includes('padrão /\\b\\d+–\\d+ of \\d+\\b/'), 'gate deve detectar paginação em inglês');
        assert.ok(found.includes('padrão /\\bOrchestrator\\b/'), 'gate deve detectar Orchestrator');
        assert.ok(found.includes('padrão /\\b\\d+ active\\b/'), 'gate deve detectar active');
        assert.ok(found.includes('"Dispatched"'));
        assert.ok(found.includes('Navigator app'));
    } finally {
        dist.cleanup();
    }
});

test('o gate cobre o vendor principal, mas não cobra literais do console no engine', () => {
    const dist = fixtureDist();
    try {
        writeFileSync(dist.engine, 'const a="Tudo em português"; const b="Invoice";');
        writeFileSync(dist.vendor, 'const v="All records";');
        writeFileSync(dist.mainVendor, 'const x="Tudo certo no chrome";');
        assert.deepEqual(scanDist(dist.root).hits, []);
        writeFileSync(dist.mainVendor, 'const x="All records";');
        assert.ok(scanDist(dist.root).hits.some((hit) => hit.term === 'All records' && hit.file.includes('vendor-')));
    } finally {
        dist.cleanup();
    }
});
