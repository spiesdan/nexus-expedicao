import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// PR-Z: console Ember servível sob prefixo (/app/expedicao/console/) e
// alcançável só pelo BFF do Nexus. O default '/' preserva staging/CI sem
// prefixo; o build de produção passa ROOT_URL via build arg.
const require = createRequire(import.meta.url);
const ENV_PATH = require.resolve('../../config/environment.js');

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

test('index.html declara <base href> e favicons a partir de rootURL', () => {
    const html = readFileSync(new URL('../../app/index.html', import.meta.url), 'utf8');
    assert.match(html, /<base href="\{\{rootURL\}\}" \/>/);
    assert.ok(html.includes('href="{{rootURL}}favicon.svg"'));
    assert.ok(html.includes('href="{{rootURL}}favicon/site.webmanifest"'));
    assert.ok(html.includes('href="{{rootURL}}assets/vendor.css"'));
    assert.ok(html.includes('src="{{rootURL}}assets/vendor.js"'));
});
