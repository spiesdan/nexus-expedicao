#!/usr/bin/env node
/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (ver MODIFICATIONS.md). */
// P3.0.3 + P3.1b — smoke de boot do console no artefato real (dist do build de produção):
// sobe o dist num servidor estático local e abre /pedidos no Chromium headless.
// P3.1b: o contexto same-origin do BFF (`GET /api/v1/expedicao/console/context`,
// cookie/credentials) restaura a sessão Ember sem form próprio; 401 leva ao
// login do Nexus (`/login?next=`) e não há POST em `console/auth/login`.
// Reprova se o SRI recusar scripts, se o initializer sem `initialize` quebrar o
// boot ou se o shell/Pedidos não renderizar. Usado no job `console` do CI.
//
// Requer `playwright-core` (PW_MODULE_DIR=<dir com node_modules>) e um Chrome/Chromium
// instalado (CHROME_PATH ou caminhos padrão; o runner ubuntu tem google-chrome).
//
// Uso:
//   PW_MODULE_DIR=/tmp/pw/node_modules node scripts/smoke-console-boot.mjs dist

import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, normalize, resolve, sep } from 'node:path';
import process from 'node:process';

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.map': 'application/json',
    '.txt': 'text/plain; charset=utf-8',
};

const APP_PREFIXES = ['/assets/', '/engines-dist/', '/icons/', '/fonts/', '/images/', '/favicon/'];

/** Tags locais de script/stylesheet do index.html (para exigir SRI não vazio). */
function localAssetTags(html) {
    const out = [];
    for (const match of html.matchAll(/<(script|link)\b[^>]*>/gi)) {
        const tag = match[0];
        const attrs = {};
        for (const attr of tag.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*"([^"]*)"/g)) {
            attrs[attr[1].toLowerCase()] = attr[2];
        }
        const isScript = match[1].toLowerCase() === 'script' && attrs.src !== undefined;
        const isStylesheet = match[1].toLowerCase() === 'link' && /(?:^|\s)stylesheet(?:\s|$)/i.test(attrs.rel || '') && attrs.href !== undefined;
        if (!isScript && !isStylesheet) {
            continue;
        }
        const url = isScript ? attrs.src : attrs.href;
        if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url)) {
            continue;
        }
        out.push({ url, integrity: (attrs.integrity || '').trim() });
    }
    return out;
}

function loadPlaywrightCore() {
    const moduleDir = process.env.PW_MODULE_DIR;
    const requireFrom = moduleDir ? createRequire(join(moduleDir, 'noop.js')) : createRequire(import.meta.url);
    try {
        return requireFrom('playwright-core');
    } catch (firstError) {
        try {
            return requireFrom('playwright');
        } catch {
            throw new Error(`playwright-core não encontrado (defina PW_MODULE_DIR): ${firstError.message}`);
        }
    }
}

function findChrome() {
    const candidates = [
        process.env.CHROME_PATH,
        '/usr/bin/google-chrome',
        '/usr/bin/google-chrome-stable',
        '/opt/google/chrome/chrome',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser',
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ].filter(Boolean);
    return candidates.find((candidate) => existsSync(candidate)) || undefined;
}

function startStaticServer(dist, rootUrl = '/') {
    // O build com ROOT_URL=/app/expedicao/console/ declara o prefixo no meta
    // nexus-root-url: o browser pede /app/expedicao/console/assets/..., e o
    // BFF do Nexus (em produção) faz o strip antes de chegar ao nginx. Aqui o
    // server do smoke faz o mesmo strip para exercitar o build prefixado.
    const prefix = rootUrl === '/' ? '' : rootUrl.replace(/\/+$/, '');
    const server = createServer((request, response) => {
        try {
            const url = new URL(request.url, 'http://127.0.0.1');
            if (url.pathname.startsWith('/api/')) {
                response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
                response.end('{}');
                return;
            }
            let pathname;
            try {
                pathname = decodeURIComponent(url.pathname);
            } catch {
                pathname = url.pathname;
            }
            if (prefix) {
                if (pathname === prefix) {
                    pathname = '/';
                } else if (pathname.startsWith(`${prefix}/`)) {
                    pathname = pathname.slice(prefix.length);
                } else {
                    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
                    response.end('not found');
                    return;
                }
            }
            let file = join(dist, normalize(pathname));
            const insideDist = file === dist || file.startsWith(dist + sep);
            let exists = insideDist && existsSync(file) && statSync(file).isFile();
            if (!exists && insideDist && !APP_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
                file = join(dist, 'index.html');
                exists = true;
            }
            if (!exists) {
                response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
                response.end('not found');
                return;
            }
            response.writeHead(200, {
                'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
                'cache-control': 'no-store',
            });
            if (request.method === 'HEAD') {
                response.end();
                return;
            }
            createReadStream(file).pipe(response);
        } catch (error) {
            response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
            response.end(String(error.message));
        }
    });
    return new Promise((resolveServer, rejectServer) => {
        server.once('error', rejectServer);
        server.listen(0, '127.0.0.1', () => resolveServer(server));
    });
}

async function main() {
    const [distArg] = process.argv.slice(2);
    if (!distArg) {
        console.error('Uso: node scripts/smoke-console-boot.mjs <dist>');
        process.exit(2);
    }
    const dist = resolve(distArg);
    if (!existsSync(join(dist, 'index.html'))) {
        throw new Error(`${dist} não tem index.html`);
    }
    // Prefixo do build (rootURL) lido do meta nexus-root-url do index.html
    // gerado. Não usamos <base href>: o HistoryLocation do Ember soma
    // baseURL + rootURL e um <base> igual ao rootURL duplicaria o prefixo.
    const indexHtml = readFileSync(join(dist, 'index.html'), 'utf8');
    const rootMeta = indexHtml.match(/<meta\s+name="nexus-root-url"\s+content="([^"]*)"/i);
    const rootUrl = rootMeta && rootMeta[1] ? rootMeta[1] : '/';
    if (!/^\/(?:[A-Za-z0-9._~-]+\/)*$/.test(rootUrl) || rootUrl.includes('..')) {
        throw new Error(`rootURL inválido no index.html: ${rootUrl}`);
    }
    const prefix = rootUrl === '/' ? '' : rootUrl.replace(/\/+$/, '');
    const missingIntegrity = localAssetTags(indexHtml).filter((asset) => !asset.integrity);

    const { chromium } = loadPlaywrightCore();
    const server = await startStaticServer(dist, rootUrl);
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}`;
    const executablePath = findChrome();
    const browser = await chromium.launch({
        headless: true,
        executablePath,
        args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });

    // Contexto sintético mínimo (A8) devolvido pelo BFF no smoke; nenhum dado real.
    const contextoSmoke = {
        data: {
            usuario: { id: '00000000-0000-4000-8000-000000000001', nome: 'Pessoa Sintética' },
            organizacao: { id_publico: 'org-sintetica', nome: 'Organização Sintética' },
            papel: 'manager',
            escopo: ['expedicao:read', 'expedicao:write', 'expedicao:dispatch', 'expedicao:manage'],
            capabilities: { read: true, write: true, dispatch: true, manage: true },
            locale: 'pt-BR',
            build: { version: '0.0.0-dev', commit: 'smoke', source_url: 'https://github.com/spiesdan/nexus-expedicao' },
            marca: { nome: 'Organização Sintética' },
            flags: { console_habilitado: true, white_label: false },
            csrf_token: 'csrf-smoke-nao-secreto',
            expira_em: '2099-01-01T00:00:00.000Z',
        },
    };

    const pageErrors = [];
    const consoleErrors = [];
    const failedAssets = [];
    const externalRequests = [];
    const authLoginRequests = [];
    const contextRequests = [];
    const apiRequests = [];
    const httpErrors = [];
    let contextStatus = 200;
    const pedidosPath = `${prefix}/pedidos`;
    const nextEsperado = prefix ? pedidosPath : '/app/expedicao/console';

    try {
        const context = await browser.newContext({
            viewport: { width: 1440, height: 900 },
            locale: 'pt-BR',
            colorScheme: 'dark',
        });
        // Cookie de sessão sintético: o smoke prova que o GET do contexto o envia.
        await context.addCookies([{ name: 'nexus_session', value: 'sessao-sintetica-smoke', url: base }]);

        const wire = (page, cenario) => {
            page.on('pageerror', (error) => pageErrors.push(`${cenario}: ${String(error?.stack || error).slice(0, 1200)}`));
            page.on('console', (message) => {
                if (message.type() === 'error' || message.type() === 'warning') {
                    consoleErrors.push(`${cenario} ${message.type()}: ${message.text().slice(0, 600)}`);
                }
            });
            page.on('requestfailed', (request) => {
                const url = request.url();
                if (/\.(?:js|css|mjs)(?:[?#]|$)/i.test(url)) {
                    failedAssets.push(`${url} :: ${request.failure()?.errorText || 'failed'}`);
                }
            });
            page.on('response', (response) => {
                const url = response.url();
                let pathname = '';
                try {
                    pathname = new URL(url).pathname;
                } catch {
                    pathname = '';
                }
                if (response.status() >= 400 && /\.(?:js|css|mjs)(?:[?#]|$)/i.test(url)) {
                    failedAssets.push(`${url} :: HTTP ${response.status()}`);
                }
                if (response.status() >= 400 && pathname.startsWith('/api/')) {
                    httpErrors.push(`${cenario} ${response.status()} ${response.request().method()} ${pathname}`);
                }
            });
        };
        const instrumentar = (page) => {
            return page.addInitScript(() => {
                window.addEventListener('unhandledrejection', (event) => {
                    const motivo = event.reason;
                    const detalhe = motivo && typeof motivo === 'object' ? motivo.stack || motivo.message || String(motivo) : String(motivo);
                    console.error(`P31B_UNHANDLED_REJECTION ${detalhe}`.slice(0, 900));
                });
            });
        };

        await context.route('**/*', async (route) => {
            const request = route.request();
            const url = request.url();
            let parsed = null;
            try {
                parsed = new URL(url);
            } catch {
                parsed = null;
            }
            const pathname = parsed ? parsed.pathname : '';
            if (pathname === '/login') {
                return route.fulfill({
                    status: 200,
                    contentType: 'text/html; charset=utf-8',
                    body: '<!doctype html><html lang="pt-BR"><body><h1>Login do Nexus (stub do smoke)</h1></body></html>',
                });
            }
            if (pathname.startsWith('/api/')) {
                if (!apiRequests.includes(`${request.method()} ${pathname}`)) {
                    apiRequests.push(`${request.method()} ${pathname}`);
                }
                if (pathname.includes('/console/auth/login')) {
                    authLoginRequests.push(`${request.method()} ${pathname}`);
                }
                if (pathname === '/api/v1/expedicao/console/context') {
                    const headers = request.headers();
                    contextRequests.push({
                        method: request.method(),
                        cookie: headers['cookie'] || '',
                        authorization: headers['authorization'] || '',
                    });
                    if (contextStatus === 401) {
                        return route.fulfill({
                            status: 401,
                            contentType: 'application/json; charset=utf-8',
                            body: JSON.stringify({ error: { code: 'unauthenticated', message: 'Sessão inválida.' } }),
                        });
                    }
                    return route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', body: JSON.stringify(contextoSmoke) });
                }
                if (pathname.startsWith('/api/v1/expedicao-bff/commercial-orders')) {
                    // Lista vazia no contrato do BFF para a tela Pedidos renderizar sem dados reais.
                    return route.fulfill({
                        status: 200,
                        contentType: 'application/json; charset=utf-8',
                        body: JSON.stringify({ data: { pedidos: [], total: 0, pagina: 1, por_pagina: 50, limite: 200, vendedores: [], opcoes: { status: [], origens: [] } } }),
                    });
                }
                if (pathname.includes('/expedicao-bff/flags')) {
                    return route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', body: JSON.stringify({ data: [] }) });
                }
                // Componentes stock do shell (Notificações/Chat) ainda consultam rotas sem BFF
                // nesta fase e não tratam a rejeição do Ember Data. O smoke responde vazio no
                // formato REST que o serializer espera, só para o shell não gerar pageerror
                // alheio ao SSO; o BFF real não expõe essas rotas em P3.1.
                if (pathname === '/api/v1/expedicao/console/notifications') {
                    return route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', body: JSON.stringify({ notifications: [] }) });
                }
                if (pathname === '/api/v1/expedicao/console/chat-channels') {
                    return route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', body: JSON.stringify({ 'chat-channels': [] }) });
                }
                if (pathname === '/api/v1/expedicao/console/chat-channels/unread-count') {
                    return route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', body: JSON.stringify({ unreadCount: 0, channels: [] }) });
                }
                // Stock sem BFF nesta prévia responde 404 como no BFF real; 200 com corpo vazio
                // faria o Ember Data popular array gerenciado com null (pageerror no vendor).
                return route.fulfill({
                    status: 404,
                    contentType: 'application/json; charset=utf-8',
                    body: JSON.stringify({ error: { code: 'not_found', message: 'Recurso não disponível nesta prévia.' } }),
                });
            }
            if (!url.startsWith(base + '/') && !url.startsWith('data:') && !url.startsWith('blob:')) {
                externalRequests.push(url);
                return route.abort();
            }
            return route.continue();
        });

        // 1) Contexto 200 → sessão Ember restaurada e Pedidos renderiza, sem form próprio.
        const page = await context.newPage();
        await instrumentar(page);
        wire(page, '200');
        await page.goto(`${base}${pedidosPath}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
        let pedidosVisible = true;
        try {
            await page.waitForSelector('[data-test-nexus-pedidos="lista"]', { state: 'visible', timeout: 90000 });
        } catch {
            pedidosVisible = false;
        }
        await page.waitForTimeout(1500);

        const state = await page.evaluate(() => ({
            title: document.title,
            lang: document.documentElement.lang,
            theme: document.documentElement.dataset.theme || null,
            bodyClasses: document.body ? document.body.className : '',
            url: window.location.pathname,
            bodyText: document.body ? (document.body.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 500) : '',
            loginPresent: Boolean(document.querySelector('[data-test-login-email]')),
            pedidosPresent: Boolean(document.querySelector('[data-test-nexus-pedidos="lista"]')),
            pedidosTitulo: Boolean(document.querySelector('[data-test-pedidos-titulo]')),
        }));

        // 2) Contexto 401 → login do Nexus com next same-origin; sem form próprio.
        // A página do cenário 200 é fechada antes para o 401 não atingir requisições tardias dela.
        await page.close();
        contextStatus = 401;
        const page401 = await context.newPage();
        await instrumentar(page401);
        wire(page401, '401');
        try {
            await page401.goto(`${base}${pedidosPath}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
        } catch {
            // o redirecionamento ao login pode interromper a navegação inicial; o waitForURL abaixo decide
        }
        let loginNexus = true;
        try {
            await page401.waitForURL((url) => url.pathname === '/login', { timeout: 60000 });
        } catch {
            loginNexus = false;
        }
        const redirectUrl = page401.url();
        let redirect = null;
        try {
            redirect = new URL(redirectUrl);
        } catch {
            redirect = null;
        }
        const loginState = await page401.evaluate(() => ({
            url: window.location.pathname + window.location.search,
            loginPresent: Boolean(document.querySelector('[data-test-login-email]')),
            stubLoginPresent: Boolean(document.querySelector('h1')),
        }));

        const sriFailures = consoleErrors.filter((text) => /integrity/i.test(text) && /digest|attribute|load/i.test(text));
        const initializeFailures = [...consoleErrors, ...pageErrors].filter((text) => /initialize is not a function/i.test(text));
        const bootErrorVisible = /não conseguiu iniciar/i.test(state.bodyText);
        const forbiddenExternal = externalRequests.filter((url) => /fleetbase|fleet-ops|project-osrm/i.test(url));
        const nextRecebido = redirect ? redirect.searchParams.get('next') : null;

        const checks = {
            ssoContexto200: pedidosVisible && state.pedidosPresent && state.pedidosTitulo,
            ssoUrlPreservada: state.url === pedidosPath,
            ssoSemFormProprio: !state.loginPresent,
            ssoContextoComCookie: contextRequests.some((request) => request.method === 'GET' && /(?:^|;\s*)nexus_session=/.test(request.cookie)),
            ssoContextoSemBearer: contextRequests.every((request) => request.authorization === ''),
            ssoSemPostLoginProprio: authLoginRequests.length === 0,
            sso401RedirecionaLoginNexus: loginNexus && Boolean(redirect) && redirect.pathname === '/login',
            sso401NextSameOrigin: nextRecebido === nextEsperado,
            sso401SemFormProprio: !loginState.loginPresent && loginState.stubLoginPresent,
            noPageErrors: pageErrors.length === 0,
            noSriFailures: sriFailures.length === 0,
            noInitializeFailures: initializeFailures.length === 0,
            noFailedJsCssAssets: failedAssets.length === 0,
            indexAssetsHaveIntegrity: missingIntegrity.length === 0,
            noBootErrorScreen: !bootErrorVisible,
            noForbiddenExternalRequests: forbiddenExternal.length === 0,
            hasTitle: typeof state.title === 'string' && state.title.trim().length > 0,
            hasLang: typeof state.lang === 'string' && state.lang.trim().length > 0,
            emberBooted: /ember-application/.test(state.bodyClasses || ''),
        };
        const failed = Object.entries(checks)
            .filter(([, ok]) => !ok)
            .map(([name]) => name);

        const summary = {
            dist,
            rootUrl,
            chrome: executablePath || '(playwright registry)',
            url: `${base}${state.url || pedidosPath}`,
            checks,
            state,
            redirect: { url: redirect ? `${redirect.pathname}${redirect.search}` : redirectUrl, next: nextRecebido, nextEsperado, loginState },
            contextRequests: contextRequests.slice(0, 10),
            authLoginRequests: authLoginRequests.slice(0, 10),
            apiRequests: apiRequests.slice(0, 40),
            httpErrors: httpErrors.slice(0, 20),
            sriFailures,
            initializeFailures,
            pageErrors,
            failedAssets,
            missingIntegrity: missingIntegrity.map((asset) => asset.url).slice(0, 20),
            forbiddenExternal,
            externalRequests: [...new Set(externalRequests)].slice(0, 10),
            consoleErrors: consoleErrors.slice(0, 20),
            failed,
        };

        if (failed.length > 0) {
            console.error('smoke-console-boot FALHOU:', JSON.stringify(summary, null, 2));
            process.exitCode = 1;
        } else {
            console.log(
                'smoke-console-boot OK:',
                JSON.stringify({
                    url: summary.url,
                    title: state.title,
                    lang: state.lang,
                    theme: state.theme,
                    sso: 'contexto200+sessaoEmber',
                    redirect401: summary.redirect,
                    checks: Object.keys(checks).length,
                    externalRequests: summary.externalRequests,
                })
            );
        }
        await context.close();
    } finally {
        await browser.close().catch(() => {});
        await new Promise((resolveClose) => server.close(resolveClose));
    }
}

main().catch((error) => {
    console.error('smoke-console-boot ERRO:', error && error.stack ? error.stack : error);
    process.exit(1);
});
