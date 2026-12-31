import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    KNOWN_CONSOLE_ENGLISH,
    KNOWN_ENGLISH,
    KNOWN_ENGLISH_PATTERNS,
    KNOWN_FLEETOPS_ENGLISH,
    KNOWN_FLEETOPS_PATTERNS,
    KNOWN_LEDGER_ENGLISH,
    KNOWN_LEDGER_PATTERNS,
    KNOWN_VENDOR_ENGLISH,
    KNOWN_VENDOR_PATTERNS,
    bundleFiles,
    compiledAttributeCandidates,
    contrastRatio,
    englishJsUiCandidates,
    englishTextNodeCandidates,
    scanDist,
    splitLegalSegments,
    stripTranslationCatalogs,
} from '../../scripts/check-engine-ptbr.mjs';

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
    assert.ok(KNOWN_LEDGER_ENGLISH.length >= 30);
    assert.ok(KNOWN_LEDGER_PATTERNS.length >= 8);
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


test('o gate falha para os resíduos vendor da rodada 907f8216 (hunks parciais, componentes, chrome)', () => {
    const dist = fixtureDist();
    try {
        const residuals = [
            'Comments couldn’t load.',
            'This page cannot be embedded here, but you can open it in a new tab.',
            'Default dock for this role',
            'Just for you',
            'Role: {{role.name}}',
            'Are you sure you want to delete these',
            'Click to upload image',
            'Select from map',
            'View all notifications',
            'Select All',
            'Select None',
            'Waiting for you',
            'Select one or more teammates',
            'None yet. Write what your team should know.',
            'You are not in this conversation.',
            'Re-verify your email address and click Send to continue.',
            'Configure the report and press the execute button to preview the results.',
            'New Chat',
            'Search Input',
            'Canvas Settings',
            'Organization settings',
        ];
        writeFileSync(dist.mainVendor, residuals.map((s) => `const x=${JSON.stringify(s)};`).join('\n'));
        const found = scanDist(dist.root).hits.map((hit) => hit.term).join('\n');
        for (const term of [
            'Comments couldn’t load.',
            'open it in a new tab.',
            'Default dock for this role',
            'Just for you',
            'Role:',
            'Are you sure you want to delete these',
            'Click to upload image',
            'Select from map',
            'View all notifications',
            'Select All',
            'Waiting for you',
            'Select one or more teammates',
            'None yet. Write what your team should know.',
            'You are not in this conversation.',
            'Re-verify your email address and click Send to continue.',
            'Configure the report and press the execute button to preview the results.',
            'New Chat',
            'Search Input',
            'Canvas Settings',
            'Organization settings',
        ]) {
            assert.ok(found.includes(term), `gate vendor deve detectar ${JSON.stringify(term)}`);
        }
    } finally {
        dist.cleanup();
    }
});

test('o gate falha para ledger-engine com famílias e fallbacks JS próprios', () => {
    const dist = fixtureDist();
    try {
        const ledgerDir = join(dist.root, 'engines-dist', '@fleetbase', 'ledger-engine', 'assets');
        mkdirSync(ledgerDir, { recursive: true });
        const ledger = join(ledgerDir, 'engine-ledger.js');
        writeFileSync(
            ledger,
            [
                'const a="Open this refund with your GNU Taler wallet.";',
                'const b="The report couldn’t load.";',
                'const c="Try again";',
                'const d="Select the provider Ledger should use for invoice checkout, payment confirmation, refunds, and settlement tracking.";',
                'const e="Use the gateway details screen to register webhooks, create test orders, and inspect diagnostics.";',
                'const f="Create accounts in the Chart of Accounts to see entries here.";',
                'const g="Latest journal entries posted to the ledger";',
                'const h="Wallets by Owner Type"; const i="Activity in the period";',
                'const j="Failed to load invoice. Please try again later.";',
                'const k="Unable to load AR aging";',
                'const l="Payment failed. Please try again.";',
                'const m="Select a refundable payment.";',
            ].join('\n')
        );
        writeFileSync(dist.engine, 'const ok="Tudo em português"; const x="Try again";');
        const hits = scanDist(dist.root).hits;
        const found = hits.map((hit) => hit.term).join('\n');
        for (const term of [
            'Open this refund with your GNU Taler wallet.',
            'The report couldn’t load.',
            'Try again',
            'Select the provider Ledger should use',
            'Use the gateway details screen',
            'Create accounts in the Chart of Accounts',
            'Latest journal entries posted to the ledger',
            'Wallets by Owner Type',
            'Activity in the period',
            'Failed to load invoice. Please try again later.',
            'Unable to load AR aging',
            'Payment failed. Please try again.',
            'Select a refundable payment.',
        ]) {
            assert.ok(found.includes(term) || hits.some((hit) => hit.term.includes(term.slice(0, 24))), `gate ledger deve detectar ${JSON.stringify(term)}`);
        }
        assert.ok(hits.every((hit) => hit.file.endsWith('engine-ledger.js')), 'famílias do ledger não podem vazar para o engine Fleet-Ops');
    } finally {
        dist.cleanup();
    }
});

test('heurística fora da lista fecha B-04 e ignora catálogo de tradução, pt-BR e literal legal', () => {
    const dist = fixtureDist();
    try {
        const catalog = 'e.default=[["ar-ae",{}],["en-us",{"x":"The page could not be loaded"}]];';
        const nodes = 'const t=[1,"The widget could not load"]; const u=[1,"Não foi possível carregar o widget."]; const v=[1,"Tudo certo aqui"];';
        assert.deepEqual(englishTextNodeCandidates(stripTranslationCatalogs(catalog + nodes)), ['The widget could not load']);
        assert.deepEqual(englishTextNodeCandidates(stripTranslationCatalogs('e.default=[["ar-ae",{}]]; const l=[1,"Open source and commercial licensing"];')), ['Open source and commercial licensing']);
        assert.deepEqual(englishTextNodeCandidates(stripTranslationCatalogs('e.default=[["ar-ae",{}]]; const l=[1,"Open source and commercial licensing"];'), { allowLegal: true }), []);
        writeFileSync(dist.mainVendor, catalog + nodes);
        writeFileSync(dist.engine, '[1,"The engine widget could not load"]');
        const hits = scanDist(dist.root).hits;
        assert.ok(hits.some((hit) => hit.file.includes('vendor-') && hit.term.includes('heurística inglês: "The widget could not load"')));
        assert.ok(!hits.some((hit) => hit.term.includes('The page could not be loaded')), 'catálogo en-us não pode gerar falso positivo');
        assert.ok(!hits.some((hit) => hit.term.includes('Não foi possível')), 'pt-BR não pode gerar falso positivo');
        assert.ok(hits.some((hit) => hit.term.includes('heurística inglês: "The engine widget could not load"') && hit.file.endsWith('engine-abc123.js')), 'heurística também cobre o fleetops-engine');
    } finally {
        dist.cleanup();
    }
});


test('helper format-date-fns aplica patch sem TDZ e formata em pt-BR', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const { format, parse, parseISO, isValid } = await import('date-fns');
    const ptBR = (await import('date-fns/locale/pt-BR/index.js')).default;
    const source = readFileSync(resolve(process.cwd(), 'node_modules/@fleetbase/ember-ui/addon/helpers/format-date-fns.js'), 'utf8');
    assert.ok(!source.includes('const chosenLocale = locale ?? ptBR;\n    const {'), 'chosenLocale deve vir depois da desestruturação (TDZ)');
    const body = source
        .replace(/^import .*$/gm, '')
        .replace(/export default helper\(/, 'return helper(');
    const helper = (fn) => fn;
    const formatDateFns = new Function('helper', 'parse', 'parseISO', 'format', 'isValid', 'ptBR', body)(helper, parse, parseISO, format, isValid, ptBR);
    const out = formatDateFns([new Date(2026, 11, 31), 'PPP'], {});
    assert.match(out, /31 de dezembro de 2026/);
    assert.equal(formatDateFns([null, 'PPP'], { fallback: '—' }), '—');
});


test('englishJsUiCandidates cobre literais JS de UI (vendor/ledger) fora de [1,"…"] e ignora pt-BR/legal', () => {
    const text = `
        const vendor = { label: "Alerts", title: "Adapter Error", body: "Once this custom field is deleted it will not be recoverable and you will lose all data assosciated.", "aria-label": "Decline the invitation from Acme" };
        const filters = [{ label: 'Billing' }, { label: 'Mentions' }, { label: 'Today' }, { label: 'Earlier' }, { label: 'Overview' }];
        const ledger = { label: "Asset", title: "Suspended", acceptButtonText: "Transfer", message: "Refund issued successfully.", description: "Checks whether Ledger can authenticate against Taler with the stored credentials." };
        const status = { label: "Active", value: "active" }; const pay = { label: "Bank Transfer", value: "bank_transfer" };
        notifications.error("Failed to load data sources");
        notifications.success("Refund URI copied.");
        const pt = { label: "Hoje", title: "Visão geral", body: "Depois de excluído, este campo não poderá ser recuperado." };
        const legal = { label: "Open source and commercial licensing" };
        const code = { name: "foo", value: "asset", label: "html-class" };
    `;
    const found = englishJsUiCandidates(text);
    for (const term of [
        'Alerts', 'Adapter Error', 'Once this custom field is deleted', 'Decline the invitation from Acme',
        'Billing', 'Mentions', 'Today', 'Earlier', 'Overview', 'Asset', 'Suspended', 'Transfer', 'Refund issued successfully.',
        'Checks whether Ledger can authenticate', 'Active', 'Bank Transfer', 'Failed to load data sources', 'Refund URI copied.',
    ]) {
        assert.ok(found.some((phrase) => phrase.includes(term)), `heurística JS deve detectar ${JSON.stringify(term)} (achou ${JSON.stringify(found)})`);
    }
    for (const ignored of ['Hoje', 'Visão geral']) {
        assert.ok(!found.some((phrase) => phrase.includes(ignored)), `não deve apontar ${JSON.stringify(ignored)}`);
    }
    // A exceção de literal legal só vale quando escopada ao módulo legal (allowLegal).
    assert.ok(found.some((phrase) => phrase.includes('Open source and commercial licensing')), 'fora do módulo legal o literal legal não é isento');
    const scoped = englishJsUiCandidates(text, { allowLegal: true });
    assert.ok(!scoped.some((phrase) => phrase.includes('Open source and commercial licensing')), 'allowLegal ignora o literal legal dentro do módulo legal');
});

test('o gate falha para literais JS de UI em vendor, ledger e engine com heurística JS', () => {
    const dist = fixtureDist();
    try {
        const ledgerDir = join(dist.root, 'engines-dist', '@fleetbase', 'ledger-engine', 'assets');
        mkdirSync(ledgerDir, { recursive: true });
        writeFileSync(
            dist.mainVendor,
            'const a={label:"Alerts",title:"Adapter Error"}; notifications.error("Failed to load data sources"); const ok={label:"Hoje"};'
        );
        writeFileSync(
            join(ledgerDir, 'engine-ledger.js'),
            'const b={label:"Asset",acceptButtonText:"Transfer"}; const c={label:"Active"}; notifications.success("Refund URI copied."); const ok={label:"Ativo"};'
        );
        writeFileSync(dist.engine, 'const d={label:"Suspended"}; notifications.warning("1 warning");');
        const hits = scanDist(dist.root).hits.filter((hit) => hit.term.startsWith('heurística JS UI:'));
        const found = hits.map((hit) => hit.term).join('\n');
        for (const expected of ['Alerts', 'Adapter Error', 'Failed to load data sources', 'Asset', 'Transfer', 'Active', 'Refund URI copied.', 'Suspended', '1 warning']) {
            assert.ok(found.includes(expected), `gate deve detectar (JS UI) ${JSON.stringify(expected)}:\n${found}`);
        }
        assert.ok(!found.includes('Hoje'));
        assert.ok(!found.includes('Ativo'));
        assert.ok(hits.some((hit) => hit.file.includes('vendor-')));
        assert.ok(hits.some((hit) => hit.file.includes('ledger-engine')));
        assert.ok(hits.some((hit) => hit.file.includes('fleetops-engine')));
    } finally {
        dist.cleanup();
    }
});

test('exceção legal do gate é escopada por módulo (legal-notice/attribution) e não vale fora dele', () => {
    const dist = fixtureDist();
    try {
        const legalBlock = [
            'define("@fleetbase/ember-ui/components/modals/fleetbase-legal-notice",function(){return {',
            'title:"Fleetbase Legal Notices",acceptButtonText:"Done",',
            'licensing:"https://www.fleetbase.io/licensing",repo:"https://github.com/fleetbase/fleetbase",license:"https://github.com/fleetbase/fleetbase/blob/main/LICENSE.md",text:"Open source and commercial licensing"}});',
        ].join('');
        const outside = 'define("other",function(){const x={label:"Open source and commercial licensing"}; const y={acceptButtonText:"Done"};});';
        writeFileSync(dist.mainVendor, legalBlock + outside);
        const hits = scanDist(dist.root).hits;
        const found = hits.map((hit) => hit.term).join('\n');
        assert.ok(hits.some((hit) => hit.file.includes('vendor-') && hit.term === 'acceptButtonText:"Done"'), 'Done fora do módulo legal deve reprovar');
        assert.ok(hits.some((hit) => hit.term.includes('heurística JS UI: "Open source and commercial licensing"')), 'literal legal fora do módulo deve ser cobrado');
        assert.ok(!hits.some((hit) => hit.file.includes('engine-vendor-')), 'cópia engine-vendor continua ignorada');
        // O mesmo conteúdo dentro do módulo legal não gera acusação.
        const d2 = fixtureDist();
        try {
            writeFileSync(d2.mainVendor, legalBlock);
            assert.deepEqual(scanDist(d2.root).hits, []);
        } finally {
            d2.cleanup();
        }
        const segs = splitLegalSegments(legalBlock + outside);
        assert.equal(segs.filter((seg) => seg.legal).length, 1);
        assert.equal(segs.filter((seg) => !seg.legal).length, 1);
    } finally {
        dist.cleanup();
    }
});

test('o gate falha para os literais novos da QA no vendor e no ledger', () => {
    const dist = fixtureDist();
    try {
        const ledgerDir = join(dist.root, 'engines-dist', '@fleetbase', 'ledger-engine', 'assets');
        mkdirSync(ledgerDir, { recursive: true });
        writeFileSync(
            dist.mainVendor,
            [
                'const tabs=[{id:"configuration",label:"Configuration"}];',
                'const exp=[{name:"Calculate Days Between Dates"},{name:"Safe Division"}];',
                'const btn=["Use","default"]; const md={acceptButtonText:"Done"};',
                'const leaflet={zoomInTitle:"Zoom in",zoomOutTitle:"Zoom out",alt:"Marker"};',
            ].join('\n')
        );
        writeFileSync(join(ledgerDir, 'engine-ledger.js'), 'const t={label:"Configuration"};');
        const hits = scanDist(dist.root).hits;
        const found = hits.map((hit) => hit.term).join('\n');
        for (const expected of ['label:"Configuration"', 'Calculate Days Between Dates', 'Safe Division', '"Use"', 'acceptButtonText:"Done"', '"Zoom in"', '"Zoom out"', '"Marker"']) {
            assert.ok(found.includes(expected), `gate vendor deve detectar ${expected}:\n${found}`);
        }
        assert.ok(hits.some((hit) => hit.file.includes('ledger-engine') && hit.term === 'label:"Configuration"'), 'gate ledger deve detectar label Configuration');
    } finally {
        dist.cleanup();
    }
});

test('CLI do gate sai rc=0 no bundle limpo e rc≠0 com literal residual', () => {
    const dist = fixtureDist();
    const script = fileURLToPath(new URL('../../scripts/check-engine-ptbr.mjs', import.meta.url));
    try {
        writeFileSync(dist.engine, 'const ok="Tudo em português";');
        writeFileSync(dist.mainVendor, 'const ok={label:"Hoje"};');
        const clean = spawnSync(process.execPath, [script, dist.root], { encoding: 'utf8' });
        assert.equal(clean.status, 0, clean.stderr);
        writeFileSync(dist.mainVendor, 'const bad="All records";');
        const dirty = spawnSync(process.execPath, [script, dist.root], { encoding: 'utf8' });
        assert.notEqual(dirty.status, 0, 'gate precisa retornar rc≠0 com literal residual');
        assert.match(dirty.stderr, /All records/);
    } finally {
        dist.cleanup();
    }
});


test('o gate falha para os resíduos finais de vendor/ledger e para atributos posicionais compilados', () => {
    const dist = fixtureDist();
    try {
        const ledgerDir = join(dist.root, 'engines-dist', '@fleetbase', 'ledger-engine', 'assets');
        mkdirSync(ledgerDir, { recursive: true });
        const vendorResiduals = [
            'get undoLabel(){return this.args.undoLabel??"Undo"} get doneLabel(){return this.args.doneLabel??"Done"}',
            '[8,[39,9],null,[["@wrapperClass","@icon","@type","@size","@text","@onClick","@isLoading"],["mr-2","search-location","primary","sm","Lookup",[28,[37,10],[[30,0,["reverseLookup"]]],null],[30,0,["reverseLookup","isRunning"]]]]',
            '[8,[39,3],null,[["@type","@iconPrefix","@icon","@size","@text","@onClick"],["default","fas","times","sm","Done",null]]]',
            'const J=[{value:"inner",label:"Inner"},{value:"left",label:"Left"},{value:"right",label:"Right"},{value:"full",label:"Full"}];',
            'const O=[{value:"LIKE",label:"LIKE"},{value:"NOT LIKE",label:"NOT LIKE"},{value:"IN",label:"IN"},{value:"NOT IN",label:"NOT IN"},{value:"IS NULL",label:"IS NULL"},{value:"IS NOT NULL",label:"IS NOT NULL"}];',
            'const F=[{label:"Distance rule"},{label:"Fallback distance"}];',
            'const D=[{label:"Owner"},{label:"Timezone"},{label:"Members"}];',
            'const T=[{title:"Italic"},{title:"Underline"},{title:"Strikethrough"},{title:"Superscript"},{title:"Subscript"},{title:"Heading 1"},{title:"Unset"}];',
            '[8,[39,2],null,[["@onClick","@icon","@helpText"],["","align-left","Align Left"]]]',
            '[8,[39,2],null,[["@onClick","@icon","@helpText"],["","minus","Insert Horizontal Rule"]]]',
            '[8,[39,2],null,[["@onClick","@icon","@helpText"],["","youtube","Insert Youtube Video"]]]',
        ];
        writeFileSync(dist.mainVendor, vendorResiduals.join('\n'));
        writeFileSync(
            join(ledgerDir, 'engine-ledger.js'),
            [
                '[8,[39,2],null,[["@name","@helpText"],["Customer Email","Usado ao enviar uma URI de reembolso pelas linhas abaixo."]]]',
                '[8,[39,2],null,[["@name","@helpText"],["Customer Refund Link","Envie este link ao cliente."]]]',
                'title:`Refunds ${invoice.number}`',
                'const ok={label:"E-mail do cliente",title:"Reembolsos"};',
            ].join('\n')
        );
        const hits = scanDist(dist.root).hits;
        const found = hits.map((hit) => hit.term).join('\n');
        for (const expected of [
            '"Lookup"', '"Undo"', '"Done"', 'Distance rule', 'Fallback distance',
            'label:"Owner"', 'label:"Timezone"', 'label:"Members"',
            'label:"Inner"', 'label:"Left"', 'label:"Right"', 'label:"Full"',
            'label:"LIKE"', 'label:"NOT LIKE"', 'label:"IN"', 'label:"NOT IN"', 'label:"IS NULL"', 'label:"IS NOT NULL"',
            'Align Left', 'Insert Horizontal Rule', 'Insert Youtube Video', 'Italic', 'Strikethrough',
            'Customer Email', 'Customer Refund Link', 'Refunds ${',
            'heurística atributo compilado: "Lookup"',
            'heurística atributo compilado: "Done"',
            'heurística atributo compilado: "Customer Email"',
            'heurística atributo compilado: "Customer Refund Link"',
        ]) {
            assert.ok(found.includes(expected), `gate deve detectar ${expected}:\n${found}`);
        }
        assert.ok(!hits.some((hit) => hit.term.includes('E-mail do cliente')));
        assert.ok(!hits.some((hit) => hit.term.includes('Reembolsos')));
        // Atributos posicionais extraídos diretamente (par nome/valor).
        assert.deepEqual(
            compiledAttributeCandidates('[8,[39,2],null,[["@name","@helpText"],["Customer Email","Usado ao enviar."]]]'),
            ['Customer Email']
        );
        assert.deepEqual(
            compiledAttributeCandidates('[8,[39,2],null,[["@name","@helpText"],["E-mail do cliente","Usado ao enviar."]]]'),
            []
        );
        // CLI prova rc≠0 antes do rc=0 no mesmo fixture.
        const script = fileURLToPath(new URL('../../scripts/check-engine-ptbr.mjs', import.meta.url));
        const dirty = spawnSync(process.execPath, [script, dist.root], { encoding: 'utf8' });
        assert.notEqual(dirty.status, 0, dirty.stdout + dirty.stderr);
        writeFileSync(dist.mainVendor, 'const ok={label:"Hoje"}; const theme=document.documentElement.dataset.theme;');
        writeFileSync(join(ledgerDir, 'engine-ledger.js'), 'const ok={label:"Reembolsos",title:"Financeiro"};');
        const clean = spawnSync(process.execPath, [script, dist.root], { encoding: 'utf8' });
        assert.equal(clean.status, 0, clean.stderr);
    } finally {
        dist.cleanup();
    }
});

test('gate varre o CSS do selo legal: reserva do canvas, contraste AA e tema sincronizado', () => {
    const dist = fixtureDist();
    try {
        const cssPath = join(dist.root, 'assets', 'console-abc123.css');
        const goodCss = `
            :root,[data-theme=light]{--fb-surface:#ffffff;--fb-text:#0a0a0a;--fb-muted:#525252;--fb-accent:#171717;--fb-accent-fg:#fafafa;--fb-primary:#171717;--fb-primary-fg:#fafafa}
            [data-theme=dark]{--fb-surface:#171717;--fb-text:#fafafa;--fb-muted:#a1a1a1;--fb-accent:#e5e5e5;--fb-accent-fg:#171717;--fb-primary:#e5e5e5;--fb-primary-fg:#171717}
            #nexus-legal-links{position:fixed;right:0;bottom:0;left:0;z-index:40}
            body:has(#nexus-legal-links) .console-canvas{bottom:var(--nexus-legal-height,45px);height:auto}
            .fb-view-switch-count{opacity:1}
            .resource-summary .resource-summary-button.is-primary{color:var(--fb-primary-fg)}
            body[data-theme='dark'] .leaflet-control-attribution{background:rgba(23,23,23,.86)!important;color:#a1a1a1!important}
            body[data-theme='dark'] .leaflet-control-attribution a{color:#e5e5e5!important}
            @media (max-width:640px){body:has(#nexus-legal-links) .fb-phone-tabbar{bottom:var(--nexus-legal-height,0px)}}
        `;
        writeFileSync(cssPath, goodCss);
        writeFileSync(dist.mainVendor, 'const sync=document.documentElement.dataset.theme; const ok={label:"Hoje"};');
        writeFileSync(dist.engine, 'const ok="Tudo em português";');
        assert.deepEqual(scanDist(dist.root).hits, []);

        // Sem a reserva do canvas (rodapé fixo cobrindo a taskbar) reprova.
        writeFileSync(cssPath, goodCss.replace('body:has(#nexus-legal-links) .console-canvas{bottom:var(--nexus-legal-height,45px);height:auto}', ''));
        assert.ok(scanDist(dist.root).hits.some((hit) => hit.term.includes('rodapé sem reserva do canvas')));
        // Contraste: contador com opacidade antiga e botão primário sem primary-fg reprovam.
        writeFileSync(cssPath, goodCss.replace('.fb-view-switch-count{opacity:1}', '.fb-view-switch-count{opacity:.85}').replace('color:var(--fb-primary-fg)', 'color:#fff'));
        const badHits = scanDist(dist.root).hits.map((hit) => hit.term).join('\n');
        assert.match(badHits, /fb-view-switch-count precisa opacity:1/);
        assert.match(badHits, /botão primário do popover precisa color:var\(--fb-primary-fg\)/);
        // Tabbar mobile sem subir a altura do rodapé reprova.
        writeFileSync(cssPath, goodCss.replace('body:has(#nexus-legal-links) .fb-phone-tabbar{bottom:var(--nexus-legal-height,0px)}', ''));
        assert.ok(scanDist(dist.root).hits.some((hit) => hit.term.includes('tabbar mobile sem bottom')));
        // Atribuição Leaflet escura sem regras próprias reprova.
        writeFileSync(cssPath, goodCss.replace(/body\[data-theme='dark'\] \.leaflet-control-attribution[^}]+\}/g, ''));
        assert.ok(scanDist(dist.root).hits.some((hit) => hit.term.includes('atribuição do Leaflet no tema escuro')));
        // Paleta com contraste insuficiente reprova (ex.: texto #e5e7eb no claro).
        writeFileSync(cssPath, goodCss.replace('--fb-text:#0a0a0a', '--fb-text:#e5e7eb'));
        const contrastHit = scanDist(dist.root).hits.find((hit) => hit.term.includes('CSS contraste claro: --fb-text sobre --fb-surface'));
        assert.ok(contrastHit, 'gate deve reprovar token de texto com contraste <4,5:1');
        assert.ok(contrastRatio('#ffffff', '#0f766e') > 4.5);
        // Tema sem sincronização de <html> reprova (dark: vazando no claro).
        writeFileSync(cssPath, goodCss);
        writeFileSync(dist.mainVendor, 'const ok={label:"Hoje"};');
        assert.ok(scanDist(dist.root).hits.some((hit) => hit.term.includes('documentElement.dataset.theme')));
    } finally {
        dist.cleanup();
    }
});


test('B-08: gate exige exatamente as 2 URLs oficiais github.com/fleetbase no bloco legal e zero fora (inclui issues/releases/api.github.com)', () => {
    const dist = fixtureDist();
    try {
        const legal = [
            'define("@fleetbase/ember-ui/components/modals/fleetbase-legal-notice",function(){return {',
            'title:"Fleetbase Legal Notices",acceptButtonText:"Done",',
            'licensing:"https://www.fleetbase.io/licensing",',
            'repo:"https://github.com/fleetbase/fleetbase",',
            'license:"https://github.com/fleetbase/fleetbase/blob/main/LICENSE.md"}});',
        ].join('');
        writeFileSync(dist.mainVendor, legal);
        assert.deepEqual(scanDist(dist.root).hits, [], 'bloco legal com exatamente 2 URLs oficiais passa');

        writeFileSync(dist.mainVendor, legal + 'define("chrome",function(){return {href:"https://github.com/fleetbase/fleetbase/issues"};});');
        let hits = scanDist(dist.root).hits.map((hit) => hit.term).join('\n');
        assert.match(hits, /github\.com\/fleetbase fora do bloco legal/);
        assert.match(hits, /github\.com\/fleetbase\/fleetbase\/issues/);

        writeFileSync(dist.mainVendor, legal + 'define("chrome",function(){const x="https://github.com/fleetbase/fleetbase/releases"; const y=fetch("https://api.github.com/repos/fleetbase/fleetbase/releases?per_page=1");});');
        hits = scanDist(dist.root).hits.map((hit) => hit.term).join('\n');
        assert.match(hits, /github\.com\/fleetbase fora do bloco legal/);
        assert.match(hits, /github\.com\/fleetbase\/fleetbase\/releases/);
        assert.match(hits, /api\.github\.com/);

        writeFileSync(dist.mainVendor, legal.replace('license:"https://github.com/fleetbase/fleetbase/blob/main/LICENSE.md"', 'license:"https://github.com/fleetbase/fleetbase/blob/main/LICENSE.md",issues:"https://github.com/fleetbase/fleetbase/issues"'));
        assert.ok(scanDist(dist.root).hits.some((hit) => hit.term.includes('exatamente as 2 URLs github.com/fleetbase oficiais')));

        writeFileSync(dist.mainVendor, legal.replace(',license:"https://github.com/fleetbase/fleetbase/blob/main/LICENSE.md"', ''));
        assert.ok(scanDist(dist.root).hits.some((hit) => hit.term.includes('exatamente as 2 URLs github.com/fleetbase oficiais')));

        writeFileSync(dist.mainVendor, legal.replace('title:"Fleetbase Legal Notices"', 'title:"Fleetbase Legal Notices",api:"https://api.github.com/repos/fleetbase/fleetbase/releases"'));
        assert.ok(scanDist(dist.root).hits.some((hit) => hit.term === 'api.github.com no vendor'));
    } finally {
        dist.cleanup();
    }
});
