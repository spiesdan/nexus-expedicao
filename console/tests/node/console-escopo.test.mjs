/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (PR-C — recorte de menu/rotas do console ao BFF same-origin). */
// Testes do recorte PR-C: só Pedidos Fase 1 (console.pedidos/console.pedido)
// aparece no menu e nas rotas do console; o resto cai em "Use o console atual"
// com link same-origin para /app/expedicao/antigo (tela antiga sem redirect). O #27 fica preservado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const consoleRoot = join(here, '..', '..');
const repoRoot = join(consoleRoot, '..');
const read = (...partes) => readFileSync(join(consoleRoot, ...partes), 'utf8');
const readRepo = (...partes) => readFileSync(join(repoRoot, ...partes), 'utf8');

const escopoPath = join(consoleRoot, 'app', 'utils', 'nexus-console-escopo.js');
const escopo = readFileSync(escopoPath, 'utf8');
const h = await import(`data:text/javascript;base64,${Buffer.from(escopo, 'utf8').toString('base64')}`);

const routerJs = read('app', 'router.js');
const routerMapJs = read('router.map.js');
const catchJs = read('app', 'routes', 'catch.js');
const applicationRoute = read('app', 'routes', 'application.js');
const universeService = read('app', 'services', 'universe.js');
const initializerJs = read('app', 'instance-initializers', 'restringir-console.js');
const usoRouteJs = read('app', 'routes', 'console', 'uso-atual.js');
const usoTemplate = read('app', 'templates', 'console', 'uso-atual.hbs');
const usoComponentJs = read('app', 'components', 'nexus-console', 'uso-atual.js');
const usoComponentHbs = read('app', 'components', 'nexus-console', 'uso-atual.hbs');
const escopoCss = read('app', 'styles', 'nexus-console-escopo.css');
const marcaCss = read('app', 'styles', 'marca.css');
const appCss = read('app', 'styles', 'app.css');
const ciYml = readRepo('.github', 'workflows', 'ci.yml');

test('constantes e decisão de rota: só Pedidos F1, tela restrita e login; raiz cai em Pedidos; resto restringe', () => {
    assert.equal(h.CONSOLE_ATUAL_PATH, '/app/expedicao/antigo');
    assert.equal(h.CONSOLE_ROTA_PEDIDOS, 'console.pedidos');
    assert.equal(h.CONSOLE_ROTA_PEDIDO, 'console.pedido');
    assert.equal(h.CONSOLE_ROTA_RESTRITA, 'console.uso-atual');
    assert.deepEqual(h.CONSOLE_ROTAS_PERMITIDAS, ['console.pedidos', 'console.pedido', 'console.uso-atual', 'auth.login']);

    for (const permitida of ['console.pedidos', 'console.pedido', 'console.uso-atual', 'auth.login']) {
        assert.deepEqual(h.decisaoRotaConsole(permitida), { acao: 'permitir', para: null }, permitida);
    }
    for (const raiz of ['console.home', 'console.index', 'console']) {
        assert.deepEqual(h.decisaoRotaConsole(raiz), { acao: 'redirecionar', para: 'console.pedidos' }, raiz);
    }
    for (const stock of [
        'console.notifications',
        'console.turnos-e-horas',
        'console.account',
        'console.account.index',
        'console.account.auth',
        'console.settings',
        'console.settings.index',
        'console.settings.expedicao',
        'console.settings.analises',
        'console.settings.operacao-ao-vivo',
        'console.virtual',
        'console.fleet-ops',
        'console.fleet-ops.operations.orders.index',
        'console.iam',
        'console.iam.users',
        'console.ledger',
        'console.ledger.billing.invoices',
        'console.valhalla',
        'console.vroom',
        'console.admin',
        'virtual',
        'virtual.path',
        'catch',
        'rota.desconhecida',
    ]) {
        assert.deepEqual(h.decisaoRotaConsole(stock), { acao: 'restringir', para: 'console.uso-atual' }, stock);
    }
    assert.deepEqual(h.decisaoRotaConsole(null), { acao: 'restringir', para: 'console.uso-atual' });
    assert.deepEqual(h.decisaoRotaConsole(''), { acao: 'restringir', para: 'console.uso-atual' });
});

test('allowlist do menu de header: só Pedidos (e atalhos filhos) passa', () => {
    const pedidos = { id: 'pedidos-comerciais', slug: 'pedidos', title: 'Pedidos', route: 'console.pedidos' };
    assert.equal(h.itemMenuHeaderPermitido(pedidos), true);
    assert.equal(h.itemMenuHeaderPermitido({ slug: 'pedidos', title: 'Pedidos', route: 'console.pedidos' }), true);
    assert.equal(h.itemMenuHeaderPermitido({ id: 'pedidos-comerciais', title: 'Pedidos', route: 'console.pedidos' }), true);
    assert.equal(h.itemMenuHeaderPermitido({ title: 'Pedidos', route: 'console.pedidos' }), true);
    assert.equal(h.itemMenuHeaderPermitido({ id: 'x', slug: 'x', route: 'console.pedidos', _isShortcut: true, _parentId: 'pedidos-comerciais' }), true);
    for (const item of [
        null,
        undefined,
        {},
        { title: 'Expedição', route: 'console.fleet-ops', slug: 'fleet-ops', id: 'fleet-ops' },
        { title: 'Financeiro', route: 'console.ledger', slug: 'ledger', id: 'ledger' },
        { title: 'IAM', route: 'console.iam', slug: 'iam', id: 'iam' },
        { title: 'Equipe', route: 'console.turnos-e-horas', slug: 'equipe', id: 'equipe' },
        { title: 'Turnos e horas', route: 'console.turnos-e-horas', slug: 'turnos-e-horas', _isShortcut: true, _parentId: 'equipe' },
        { title: 'Outro', route: 'console.pedidos', slug: 'outro', id: 'outro' },
    ]) {
        assert.equal(h.itemMenuHeaderPermitido(item), false, JSON.stringify(item));
    }
    assert.deepEqual(h.filtrarMenuHeader([pedidos, { title: 'Equipe', slug: 'equipe', route: 'console.turnos-e-horas' }]), [pedidos]);
    assert.deepEqual(h.filtrarMenuHeader(null), []);
});

test('chamada de registro de header: bloqueia extensões stock e Equipe, deixa passar Pedidos', () => {
    assert.equal(h.chamadaRegistroMenuPermitida('Pedidos', 'console.pedidos', { icon: 'file-lines', priority: 1 }), true);
    assert.equal(h.chamadaRegistroMenuPermitida('Pedidos', 'console.pedidos'), true);
    assert.equal(h.chamadaRegistroMenuPermitida('Expedição', 'console.fleet-ops', { priority: 0 }), false);
    assert.equal(h.chamadaRegistroMenuPermitida('Financeiro', 'console.ledger', { priority: 4 }), false);
    assert.equal(h.chamadaRegistroMenuPermitida('IAM', 'console.iam', { priority: 3 }), false);
    assert.equal(h.chamadaRegistroMenuPermitida('Equipe', 'console.turnos-e-horas', { shortcuts: [{ title: 'Turnos e horas', route: 'console.turnos-e-horas' }] }), false);
    assert.equal(h.chamadaRegistroMenuPermitida('Pedidos', 'console.pedidos', { shortcuts: [{ title: 'Atalho', route: 'console.pedidos' }] }), false);
    assert.equal(h.chamadaRegistroMenuPermitida('Outro', 'console.pedidos', {}), false);
    assert.equal(h.chamadaRegistroMenuPermitida('Pedidos', 'console.fleet-ops', {}), false);
    assert.equal(h.chamadaRegistroMenuPermitida({ id: 'pedidos-comerciais', slug: 'pedidos', route: 'console.pedidos' }, null, {}), true);
    assert.equal(h.chamadaRegistroMenuPermitida({ id: 'equipe', slug: 'equipe', route: 'console.turnos-e-horas' }, null, {}), false);
});

test('aplicarRecorteMenuConsole poda o registry de header e bloqueia novos módulos (inclusive Equipe por flag)', () => {
    const pedidos = { id: 'pedidos-comerciais', slug: 'pedidos', title: 'Pedidos', route: 'console.pedidos' };
    const itens = [
        { id: 'fleet-ops', slug: 'fleet-ops', title: 'Expedição', route: 'console.fleet-ops' },
        pedidos,
        { id: 'ledger', slug: 'ledger', title: 'Financeiro', route: 'console.ledger' },
        { id: 'equipe', slug: 'equipe', title: 'Equipe', route: 'console.turnos-e-horas' },
        { id: 'equipe-sc-turnos-e-horas', slug: 'turnos-e-horas', title: 'Turnos e horas', route: 'console.turnos-e-horas', _isShortcut: true, _parentId: 'equipe' },
    ];
    const registros = [];
    const menuService = {
        registerHeaderMenuItem(titulo, rota, opcoes = {}) {
            registros.push({ titulo, rota, opcoes });
            itens.push({ id: 'novo', slug: titulo.toLowerCase(), title: titulo, route: rota, ...opcoes });
            for (const sc of opcoes.shortcuts || []) {
                itens.push({ title: sc.title, route: sc.route, _isShortcut: true, _parentId: titulo.toLowerCase() });
            }
            return true;
        },
    };
    const registry = { getRegistry: (secao, lista) => (secao === 'header' && lista === 'menu-item' ? itens : []) };
    const owner = {
        lookup(nome) {
            if (nome === 'service:universe/registry-service') return registry;
            if (nome === 'service:universe/menu-service') return menuService;
            return null;
        },
    };

    assert.equal(h.aplicarRecorteMenuConsole(owner), true);
    assert.deepEqual(itens, [pedidos]);
    assert.equal(typeof menuService.registerHeaderMenuItem, 'function');

    // Extensões/rotas registrando depois: stock e Equipe são descartados; Pedidos passa.
    menuService.registerHeaderMenuItem('Equipe', 'console.turnos-e-horas', { shortcuts: [{ title: 'Turnos e horas', route: 'console.turnos-e-horas' }] });
    menuService.registerHeaderMenuItem('Expedição', 'console.fleet-ops', {});
    menuService.registerHeaderMenuItem('Financeiro', 'console.ledger', {});
    assert.equal(registros.length, 0);
    assert.deepEqual(itens, [pedidos]);

    menuService.registerHeaderMenuItem('Pedidos', 'console.pedidos', { icon: 'file-lines', priority: 1 });
    assert.equal(registros.length, 1);
    assert.equal(registros[0].titulo, 'Pedidos');
    assert.equal(registros[0].rota, 'console.pedidos');
    assert.equal(itens.length, 2);

    // Idempotente: aplicar de novo não re-envolve o método.
    const aposPrimeiro = menuService.registerHeaderMenuItem;
    assert.equal(h.aplicarRecorteMenuConsole(owner), true);
    assert.equal(menuService.registerHeaderMenuItem, aposPrimeiro);
    // O registro permitido de Pedidos não foi reexecutado pela segunda aplicação.
    assert.equal(registros.length, 1);
    assert.equal(itens.filter((i) => i.route === 'console.pedidos').length, 2);

    // Sem serviços: não lança.
    assert.equal(h.aplicarRecorteMenuConsole(null), false);
    assert.equal(h.aplicarRecorteMenuConsole({ lookup: () => null }), false);
});

test('serviço universe filtra headerMenuItems; initializer poda o menu; ApplicationRoute guarda as transições', () => {
    assert.match(universeService, /import Base from '@fleetbase\/ember-core\/services\/universe';/);
    assert.match(universeService, /import \{ filtrarMenuHeader \} from '\.\.\/utils\/nexus-console-escopo';/);
    assert.match(universeService, /get headerMenuItems\(\)\s*\{\s*return filtrarMenuHeader\(super\.headerMenuItems\);/s);

    assert.match(initializerJs, /import \{ aplicarRecorteMenuConsole \} from '\.\.\/utils\/nexus-console-escopo';/);
    assert.match(initializerJs, /aplicarRecorteMenuConsole\(appInstance\)/);
    assert.match(initializerJs, /name: 'restringir-console'/);
    assert.match(initializerJs, /after: \['setup-extensions'\]/);
    assert.doesNotMatch(initializerJs, /router\.on\(/);

    assert.match(applicationRoute, /import \{ decisaoRotaConsole \} from '\.\.\/utils\/nexus-console-escopo';/);
    assert.match(applicationRoute, /aplicarGuardaConsole\(transition\)\s*\{[\s\S]*?decisaoRotaConsole\(transition\?\.targetName\)[\s\S]*?transition\?\.abort\?\.\(\)[\s\S]*?this\.router\.replaceWith\(decisao\.para\)/);
    assert.match(applicationRoute, /@action willTransition\(transition\)\s*\{\s*\/\/ PR-C:[\s\S]*?if \(!this\.aplicarGuardaConsole\(transition\)\) return;[\s\S]*?hookService\.execute\('application:will-transition'/);
    assert.match(applicationRoute, /async beforeModel\(transition\)\s*\{[\s\S]*?if \(!this\.aplicarGuardaConsole\(transition\)\) return;[\s\S]*?const shift = this\.urlSearchParams\.get\('shift'\)/);
});

test('router mantém #27 byte a byte na estrutura e adiciona a rota uso-atual; catch cai nela', () => {
    for (const fonte of [routerJs, routerMapJs]) {
        assert.match(fonte, /this\.route\('pedidos'\);/);
        assert.match(fonte, /this\.route\('pedido', \{ path: 'pedidos\/:id' \}\);/);
        assert.match(fonte, /this\.route\('uso-atual', \{ path: 'use-o-console-atual' \}\);/);
        // Rota restrita antes do catch-all virtual do console.
        const idxUso = fonte.indexOf("this.route('uso-atual'");
        const idxVirtual = fonte.indexOf("\n        this.route('virtual', { path: '/:slug' });");
        assert.ok(idxUso > 0 && idxVirtual > idxUso);
        // Rotas stock continuam no mapa (bloqueadas pela guarda), sem redirecionamento destrutivo.
        for (const rota of ['turnos-e-horas', 'settings', 'account', 'notifications']) {
            assert.ok(fonte.includes(`this.route('${rota}'`), rota);
        }
    }
    // PR-C: as engenharias stock não são montadas na Fase 1 (allowlist vazia no gerador).
    for (const engine of ['fleet-ops', 'iam', 'ledger', 'valhalla', 'vroom']) {
        assert.ok(!routerJs.includes(`as: '${engine}'`), `router.js não deve montar ${engine}`);
        assert.ok(!routerJs.includes(`@fleetbase/${engine}-engine`), `router.js não deve referenciar ${engine}`);
    }
    assert.match(catchJs, /this\.router\.replaceWith\('console\.uso-atual'\)/);
    assert.doesNotMatch(catchJs, /auth\.login/);
});

test('tela "Use o console atual": h1, link same-origin /app/expedicao/antigo, volta para Pedidos, sem host da zona', () => {
    assert.match(usoRouteJs, /export default class ConsoleUsoAtualRoute extends Route/);
    assert.match(usoTemplate, /<NexusConsole::UsoAtual \/>/);
    assert.match(usoTemplate, /page-title "Use o console atual"/);
    assert.match(usoComponentJs, /focarTitulo\(element\)/);
    assert.match(usoComponentHbs, /data-test-uso-console-atual/);
    assert.match(usoComponentHbs, /<h1 id="nexus-console-uso-titulo"[^>]*>Use o console atual<\/h1>/);
    assert.match(usoComponentHbs, /href="\/app\/expedicao\/antigo"/);
    assert.match(usoComponentHbs, /data-test-abrir-console-atual>Abrir o console atual<\/a>/);
    assert.match(usoComponentHbs, /<LinkTo @route="console\.pedidos"[^>]*data-test-uso-ir-pedidos>Ir para Pedidos<\/LinkTo>/);
    for (const fonte of [usoComponentHbs, usoRouteJs, usoTemplate, escopo]) {
        assert.doesNotMatch(fonte, /expedicao\.billhigiene\.tech/i);
        assert.doesNotMatch(fonte, /https?:\/\//i);
    }
    for (const fonte of [usoComponentHbs, usoTemplate]) {
        assert.doesNotMatch(fonte, /\{\{\{/);
        assert.doesNotMatch(fonte, /<iframe/i);
        assert.doesNotMatch(fonte, /javascript:/i);
    }
    assert.match(appCss, /@import 'nexus-console-escopo\.css';/);
    assert.match(escopoCss, /var\(--fb-text\)/);
    assert.match(escopoCss, /var\(--fb-surface\)/);
    assert.match(escopoCss, /:focus-visible/);
    assert.match(escopoCss, /min-height: 44px/);
    assert.doesNotMatch(escopoCss, /#[0-9a-fA-F]{3,8}\b/);
    assert.doesNotMatch(escopoCss, /expedicao\.billhigiene\.tech/i);
    // B1 (Design): o CTA primário no escuro precisa vencer a regra stock de âncora.
    assert.match(escopoCss, /body\[data-theme\] a\.nexus-console-uso-btn\.is-primary[\s\S]*?color: var\(--fb-primary-fg\);/);
    // B2 (Design): o rodapé legal só some nas telas de acesso, não em rota console-*.
    assert.match(marcaCss, /body\.ember-application\[class\*='auth-'\]:not\(\[class\*='console-'\]\) #nexus-legal-links\s*\{\s*display: none;/);
    assert.doesNotMatch(marcaCss, /body\.ember-application\[class\*='auth-'\] #nexus-legal-links/);
});

test('gerador de extensões não monta/carrega as engenharias stock na Fase 1', () => {
    const generatorSrc = read('lib', 'fleetbase-extensions-generator', 'index.js');
    assert.match(generatorSrc, /const EXTENSOES_PERMITIDAS = \[\];/);
    assert.match(generatorSrc, /if \(!EXTENSOES_PERMITIDAS\.includes\(packageData\.name\)\) \{\s*continue;/s);
});

test('CI roda o teste node do recorte PR-C', () => {
    assert.match(ciYml, /tests\/node\/console-escopo\.test\.mjs/);
});
