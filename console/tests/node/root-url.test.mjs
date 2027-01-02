import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// PR-Z: console Ember servível sob prefixo (/app/expedicao/console/) e
// alcançável só pelo BFF do Nexus. O default '/' preserva staging/CI sem
// prefixo; o build de produção passa ROOT_URL via build arg.
const require = createRequire(import.meta.url);
const ENV_PATH = require.resolve('../../config/environment.js');
const ROOT = new URL('../../', import.meta.url);
const read = (rel) => readFileSync(new URL(rel, ROOT), 'utf8');

function carregarEnv(valor) {
    if (valor === undefined) {
        delete process.env.ROOT_URL;
    } else {
        process.env.ROOT_URL = valor;
    }
    delete require.cache[ENV_PATH];
    return require(ENV_PATH)('production');
}

test('rootURL usa ROOT_URL quando definido e "/" por default', () => {
    const anterior = process.env.ROOT_URL;
    try {
        assert.equal(carregarEnv('/app/expedicao/console/').rootURL, '/app/expedicao/console/');
        assert.equal(carregarEnv(undefined).rootURL, '/');
    } finally {
        if (anterior === undefined) delete process.env.ROOT_URL;
        else process.env.ROOT_URL = anterior;
        delete require.cache[ENV_PATH];
    }
});

test('index.html declara o meta nexus-root-url e assets/favicons a partir de rootURL (sem <base>)', () => {
    const html = read('app/index.html');
    assert.match(html, /<meta name="nexus-root-url" content="\{\{rootURL\}\}" \/>/);
    assert.ok(!/<base\b/i.test(html), 'sem <base href> igual ao rootURL: o HistoryLocation do Ember soma baseURL + rootURL (prefixo duplicado)');
    assert.ok(html.includes('href="{{rootURL}}favicon.svg"'));
    assert.ok(html.includes('href="{{rootURL}}favicon/site.webmanifest"'));
    assert.ok(html.includes('href="{{rootURL}}assets/vendor.css"'));
    assert.ok(html.includes('src="{{rootURL}}assets/vendor.js"'));
});

test('manifest de favicon usa caminho relativo ao próprio manifest (funciona com e sem prefixo)', () => {
    const manifest = JSON.parse(read('public/favicon/site.webmanifest'));
    assert.equal(manifest.icons[0].src, '../favicon.svg');
});

test('writeAssets do boot-screen prefixa os assets de boot com o rootURL', () => {
    const bootScreen = require('../../lib/boot-screen/index.js');
    for (const [rootURL, expected] of [
        ['/app/expedicao/console/', '/app/expedicao/console/assets/nexus-boot-'],
        ['/', '/assets/nexus-boot-'],
    ]) {
        const dist = mkdtempSync(join(tmpdir(), 'nexus-boot-'));
        try {
            writeFileSync(
                join(dist, 'index.html'),
                '<head>__NEXUS_BOOT_CSS__ __NEXUS_BOOT_CONFIG__ __NEXUS_BOOT_REQUESTS__ __NEXUS_BOOT_HEAD__</head><body>__NEXUS_BOOT_SCREEN__</body>'
            );
            bootScreen.writeAssets(dist, { rootURL, environment: 'production', API: {}, APP: {} });
            const html = readFileSync(join(dist, 'index.html'), 'utf8');
            assert.ok(html.includes(`${expected}screen-`), `CSS de boot sob ${rootURL}`);
            assert.ok(html.includes(`${expected}config-`), `config de boot sob ${rootURL}`);
            assert.ok(!/["']\/assets\//.test(html.replaceAll(`${rootURL.replace(/\/$/, '')}/assets/`, '')), 'nenhum asset de boot na raiz do host');
        } finally {
            rmSync(dist, { recursive: true, force: true });
        }
    }
});

test('URLs de assets em runtime respeitam config.rootURL (socketcluster, leaflet, favicon)', () => {
    for (const rel of [
        'app/initializers/load-socketcluster-client.js',
        'app/instance-initializers/load-leaflet.js',
        'app/utils/marca.js',
    ]) {
        const src = read(rel);
        assert.match(src, /config\.rootURL/, `${rel} deve derivar o caminho de config.rootURL`);
    }
    assert.ok(!/['"]\/assets\//.test(read('app/initializers/load-socketcluster-client.js')));
    assert.ok(!/['"]\/assets\//.test(read('app/instance-initializers/load-leaflet.js')));
    assert.ok(!/['"]\/favicon\.svg['"]/.test(read('app/utils/marca.js')));
});
