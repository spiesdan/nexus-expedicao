/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (P3.1b — adapter SSO do console ao BFF Nexus). */
// P3.1b: boot busca GET /api/v1/expedicao/console/context same-origin com
// cookie/credentials; 200 restaura a sessão Ember sem token em storage; 401
// redireciona ao login do Nexus (/login?next=); sem form próprio nem POST
// console/auth/login; mutações levam X-CSRF-Token da sessão (memória).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const consoleRoot = join(here, '..', '..');
const repoRoot = join(consoleRoot, '..');
const read = (...partes) => readFileSync(join(consoleRoot, ...partes), 'utf8');
const readRepo = (...partes) => readFileSync(join(repoRoot, ...partes), 'utf8');
// Código sem comentários: as asserções estáticas não devem casar com a documentação.
const codigo = (source) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const utilPath = join(consoleRoot, 'app', 'utils', 'nexus-sso.js');
const utilSource = readFileSync(utilPath, 'utf8');
const sso = await import(`data:text/javascript;base64,${Buffer.from(utilSource, 'utf8').toString('base64')}`);

const CONTEXTO_BRUTO = {
    usuario: {
        id: '00000000-0000-4000-8000-000000000001',
        nome: 'Pessoa Sintética',
        email: 'pessoa@exemplo.invalid',
        telefone: '+55 00 00000-0000',
    },
    organizacao: {
        id_publico: 'org_sintetica_publica',
        nome: 'Organização Sintética',
        company_uuid: 'company-uuid-proibido',
        organization_id: 'organization-id-proibido',
    },
    papel: 'manager',
    escopo: ['expedicao:read', 'expedicao:write', 'expedicao:dispatch', 'expedicao:manage'],
    capabilities: { read: true, write: true, dispatch: true, manage: true, admin: true },
    locale: 'pt-BR',
    build: { version: '0.0.0-dev', commit: 'abc123', source_url: 'https://github.com/spiesdan/nexus-expedicao', segredo: 'nao-copiar' },
    marca: { nome: 'Organização Sintética', favicon: '/favicon.svg', token: 'nao-copiar' },
    flags: { console_habilitado: true, white_label: false, nested: { a: 1 } },
    csrf_token: 'csrf-da-sessao-sintetica',
    expira_em: '2099-01-01T00:00:00.000Z',
    company_uuid: 'company-uuid-proibido',
    organization_id: 'organization-id-proibido',
    session_id: 'session-id-proibido',
    token: 'token-proibido',
};

function respostaJson(status, corpo) {
    return {
        status,
        ok: status >= 200 && status < 300,
        json: async () => corpo,
    };
}

test('buscarContexto faz GET same-origin com credentials include e cache no-store, sem Authorization', async () => {
    const chamadas = [];
    const fetchImpl = async (url, init) => {
        chamadas.push({ url, init });
        return respostaJson(200, { data: CONTEXTO_BRUTO });
    };

    const resultado = await sso.buscarContexto({ fetchImpl });

    assert.equal(chamadas.length, 1);
    assert.equal(chamadas[0].url, '/api/v1/expedicao/console/context');
    assert.equal(chamadas[0].url, sso.CONSOLE_CONTEXT_URL);
    assert.equal(chamadas[0].init.method, 'GET');
    assert.equal(chamadas[0].init.credentials, 'include');
    assert.equal(chamadas[0].init.cache, 'no-store');
    assert.equal(chamadas[0].init.headers.Authorization, undefined);
    assert.equal(chamadas[0].init.headers.authorization, undefined);
    assert.equal(resultado.ok, true);
    assert.equal(resultado.status, 200);
    assert.equal(resultado.contexto.usuario.id, CONTEXTO_BRUTO.usuario.id);
    assert.equal(resultado.contexto.usuario.nome, 'Pessoa Sintética');
    assert.equal(resultado.contexto.organizacao.id_publico, 'org_sintetica_publica');
    assert.equal(resultado.contexto.papel, 'manager');
    assert.deepEqual(resultado.contexto.escopo, CONTEXTO_BRUTO.escopo);
    assert.deepEqual(resultado.contexto.capabilities, { read: true, write: true, dispatch: true, manage: true });
    assert.equal(resultado.contexto.csrf_token, 'csrf-da-sessao-sintetica');
    assert.equal(resultado.contexto.expira_em, '2099-01-01T00:00:00.000Z');
});

test('contexto normalizado descarta campos proibidos (company_uuid, organization_id, token, session_id, e-mail)', async () => {
    const fetchImpl = async () => respostaJson(200, { data: CONTEXTO_BRUTO });
    const { contexto } = await sso.buscarContexto({ fetchImpl });
    const serializado = JSON.stringify(contexto);

    for (const proibido of ['company-uuid-proibido', 'organization-id-proibido', 'session-id-proibido', 'token-proibido', 'pessoa@exemplo.invalid', '+55 00 00000-0000', 'nao-copiar']) {
        assert.equal(serializado.includes(proibido), false, `contexto não pode conter ${proibido}`);
    }
    assert.equal('company_uuid' in contexto, false);
    assert.equal('organization_id' in contexto, false);
    assert.equal('session_id' in contexto, false);
    assert.equal('token' in contexto, false);
    assert.equal('email' in contexto.usuario, false);
    assert.equal('telefone' in contexto.usuario, false);
    assert.equal('company_uuid' in contexto.organizacao, false);
    assert.equal('organization_id' in contexto.organizacao, false);
    assert.equal('admin' in contexto.capabilities, false);
    assert.deepEqual(contexto.flags, { console_habilitado: true, white_label: false });
    assert.deepEqual(contexto.marca, { nome: 'Organização Sintética', favicon: '/favicon.svg' });
    assert.deepEqual(contexto.build, { version: '0.0.0-dev', commit: 'abc123', source_url: 'https://github.com/spiesdan/nexus-expedicao' });
});

test('200 também aceita envelope sem data e contexto já normalizado', async () => {
    const fetchImpl = async () => respostaJson(200, { ...CONTEXTO_BRUTO });
    const { ok, contexto } = await sso.buscarContexto({ fetchImpl });
    assert.equal(ok, true);
    assert.equal(contexto.usuario.id, CONTEXTO_BRUTO.usuario.id);
});

test('401 no contexto devolve sessao_ausente e não cria sessão', async () => {
    const fetchImpl = async () => respostaJson(401, { error: { code: 'unauthenticated', message: 'Sessão inválida.' } });
    const resultado = await sso.buscarContexto({ fetchImpl });

    assert.equal(resultado.ok, false);
    assert.equal(resultado.status, 401);
    assert.equal(resultado.code, 'sessao_ausente');
    assert.equal(resultado.contexto, undefined);
});

test('200 com corpo inválido falha fechado (sem csrf, sem usuário, expiração inválida ou lixo)', async () => {
    const invalidos = [
        null,
        [],
        {},
        { organizacao: CONTEXTO_BRUTO.organizacao, csrf_token: 'x', expira_em: '2099-01-01T00:00:00.000Z' },
        { usuario: CONTEXTO_BRUTO.usuario, expira_em: '2099-01-01T00:00:00.000Z' },
        { usuario: CONTEXTO_BRUTO.usuario, csrf_token: 'x' },
        { usuario: CONTEXTO_BRUTO.usuario, csrf_token: 'x', expira_em: 'não é data' },
    ];
    for (const corpo of invalidos) {
        const bruto = corpo === null ? null : { data: corpo };
        const fetchImpl = async () => respostaJson(200, bruto);
        const resultado = await sso.buscarContexto({ fetchImpl });
        assert.equal(resultado.ok, false, JSON.stringify(corpo));
        assert.equal(resultado.code, 'contexto_invalido', JSON.stringify(corpo));
        assert.equal(resultado.contexto, undefined);
    }

    const jsonQuebrado = { status: 200, ok: true, json: async () => { throw new Error('bad json'); } };
    const resultado = await sso.buscarContexto({ fetchImpl: async () => jsonQuebrado });
    assert.equal(resultado.ok, false);
    assert.equal(resultado.code, 'contexto_invalido');
});

test('403/500/rede não viram sessão nem redirecionamento de login', async () => {
    for (const status of [403, 404, 429, 500, 503]) {
        const resultado = await sso.buscarContexto({ fetchImpl: async () => respostaJson(status, {}) });
        assert.equal(resultado.ok, false, String(status));
        assert.equal(resultado.status, status);
        assert.equal(resultado.code, 'contexto_indisponivel');
    }
    const rede = await sso.buscarContexto({ fetchImpl: async () => { throw new TypeError('Failed to fetch'); } });
    assert.equal(rede.ok, false);
    assert.equal(rede.status, 0);
    assert.equal(rede.code, 'indisponivel');
});

test('dadosDaSessao restaura o conteúdo Ember sem token e só reconhece sessão do adapter', () => {
    const dados = sso.dadosDaSessao(CONTEXTO_BRUTO);

    assert.equal(dados.sso, 'nexus-console');
    assert.equal(dados.sso, sso.SSO_ORIGEM);
    assert.equal(dados.user, CONTEXTO_BRUTO.usuario.id);
    assert.equal(dados.csrf_token, 'csrf-da-sessao-sintetica');
    assert.equal(dados.usuario.id, CONTEXTO_BRUTO.usuario.id);
    assert.equal(Object.prototype.hasOwnProperty.call(dados, 'token'), false);
    assert.equal(JSON.stringify(dados).includes('Bearer'), false);
    assert.equal(JSON.stringify(dados).includes('company-uuid-proibido'), false);

    const contexto = sso.contextoDaSessao(dados);
    assert.equal(contexto.usuario.id, CONTEXTO_BRUTO.usuario.id);
    assert.equal(contexto.csrf_token, 'csrf-da-sessao-sintetica');
    assert.equal(sso.tokenCsrfDaSessao(dados), 'csrf-da-sessao-sintetica');

    assert.equal(sso.contextoDaSessao({ usuario: CONTEXTO_BRUTO.usuario, csrf_token: 'x', expira_em: '2099-01-01T00:00:00.000Z' }), null);
    assert.equal(sso.tokenCsrfDaSessao({ token: 'legado', csrf_token: 'outro' }), null);
    assert.equal(sso.tokenCsrfDaSessao(undefined), null);
    assert.throws(() => sso.dadosDaSessao({ usuario: { id: 'x' } }), /contexto_invalido/);
});

test('caminho de retorno fica restrito ao console e nunca aponta para a própria tela de login', () => {
    assert.equal(sso.caminhoDeRetornoConsole({ pathname: '/app/expedicao/console/pedidos', search: '' }), '/app/expedicao/console/pedidos');
    assert.equal(sso.caminhoDeRetornoConsole({ pathname: '/app/expedicao/console/pedidos', search: '?status=aberto' }), '/app/expedicao/console/pedidos?status=aberto');
    assert.equal(sso.caminhoDeRetornoConsole({ pathname: '/app/expedicao/console', search: '' }), '/app/expedicao/console');
    assert.equal(sso.caminhoDeRetornoConsole({ pathname: '/app/expedicao/console/', search: '' }), '/app/expedicao/console');
    assert.equal(sso.caminhoDeRetornoConsole({ pathname: '/app/expedicao/console/auth', search: '?x=1' }), '/app/expedicao/console');
    assert.equal(sso.caminhoDeRetornoConsole({ pathname: '/app/expedicao/console/auth/', search: '' }), '/app/expedicao/console');
    assert.equal(sso.caminhoDeRetornoConsole({ pathname: '/app/expedicao/console-outro/pedidos', search: '' }), '/app/expedicao/console');
    assert.equal(sso.caminhoDeRetornoConsole({ pathname: '/login', search: '?next=/x' }), '/app/expedicao/console');
    assert.equal(sso.caminhoDeRetornoConsole({ pathname: 'https://evil.example/app/expedicao/console', search: '' }), '/app/expedicao/console');
    assert.equal(sso.caminhoDeRetornoConsole(undefined), '/app/expedicao/console');
});

test('urlLoginNexus monta /login?next= codificado e recusa destino hostil', () => {
    assert.equal(sso.NEXUS_LOGIN_PATH, '/login');
    assert.equal(sso.urlLoginNexus('/app/expedicao/console/pedidos?status=aberto'), '/login?next=%2Fapp%2Fexpedicao%2Fconsole%2Fpedidos%3Fstatus%3Daberto');
    assert.equal(sso.urlLoginNexus('//evil.example/x'), '/login?next=%2Fapp%2Fexpedicao%2Fconsole');
    assert.equal(sso.urlLoginNexus('https://evil.example/x'), '/login?next=%2Fapp%2Fexpedicao%2Fconsole');
    assert.equal(sso.urlLoginNexus('/\\evil.example'), '/login?next=%2Fapp%2Fexpedicao%2Fconsole');
    assert.equal(sso.urlLoginNexus('/login?next=/app/expedicao/console'), '/login?next=%2Flogin%3Fnext%3D%2Fapp%2Fexpedicao%2Fconsole');
    assert.equal(sso.urlLoginNexus(undefined), '/login?next=%2Fapp%2Fexpedicao%2Fconsole');
});

test('redirecionarLoginNexus usa location.replace com next do console', () => {
    const chamadas = [];
    const location = { pathname: '/app/expedicao/console/pedidos', search: '?pagina=2', replace: (url) => chamadas.push(url) };

    const url = sso.redirecionarLoginNexus({ location });

    assert.equal(url, '/login?next=%2Fapp%2Fexpedicao%2Fconsole%2Fpedidos%3Fpagina%3D2');
    assert.deepEqual(chamadas, [url]);

    const chamadasAssign = [];
    const semReplace = {
        pathname: '/app/expedicao/console/pedidos',
        search: '',
        replace: () => { throw new Error('sem replace'); },
        assign: (url) => chamadasAssign.push(url),
    };
    assert.equal(sso.redirecionarLoginNexus({ location: semReplace }), '/login?next=%2Fapp%2Fexpedicao%2Fconsole%2Fpedidos');
    assert.deepEqual(chamadasAssign, ['/login?next=%2Fapp%2Fexpedicao%2Fconsole%2Fpedidos']);
});

test('sairConsole chama POST /logout same-origin com CSRF da sessão, sem Authorization', async () => {
    const chamadas = [];
    const fetchImpl = async (url, init) => {
        chamadas.push({ url, init });
        return { status: 200, ok: true };
    };

    const resultado = await sso.sairConsole({ csrfToken: 'csrf-da-sessao-sintetica', fetchImpl });

    assert.deepEqual(resultado, { ok: true, status: 200 });
    assert.equal(chamadas.length, 1);
    assert.equal(chamadas[0].url, '/api/v1/expedicao/console/logout');
    assert.equal(chamadas[0].init.method, 'POST');
    assert.equal(chamadas[0].init.credentials, 'include');
    assert.equal(chamadas[0].init.headers['X-CSRF-Token'], 'csrf-da-sessao-sintetica');
    assert.equal(chamadas[0].init.headers.Authorization, undefined);
    assert.equal(chamadas[0].init.headers.authorization, undefined);
    assert.equal('Origin' in chamadas[0].init.headers, false, 'Origin é do browser, não é forjado aqui');

    const semRede = await sso.sairConsole({ csrfToken: 'x', fetchImpl: async () => { throw new TypeError('Failed to fetch'); } });
    assert.deepEqual(semRede, { ok: false, status: 0 });
});

test('store de sessão Ember continua efêmero (memória), sem token em storage', () => {
    const store = codigo(read('app', 'session-stores', 'application.js'));
    assert.match(store, /export \{ default \} from ['"]ember-simple-auth\/session-stores\/ephemeral['"]/);
    assert.doesNotMatch(store, /local-storage|session-storage|cookie/i);
});

test('autenticador nexus-console: Base do ESA, contexto no boot, 401 redireciona e logout no invalidate', () => {
    const source = codigo(read('app', 'authenticators', 'nexus-console.js'));
    assert.match(source, /import Base from ['"]ember-simple-auth\/authenticators\/base['"]/);
    assert.match(source, /class NexusConsoleAuthenticator extends Base/);
    assert.match(source, /authenticate\(\)\s*\{\s*return this\.#restaurarSessaoNexus\(\);/);
    assert.match(source, /restore\(\)\s*\{\s*return this\.#restaurarSessaoNexus\(\);/);
    assert.match(source, /buscarContexto\(\)/);
    assert.match(source, /dadosDaSessao\(resultado\.contexto\)/);
    assert.match(source, /resultado\.status === 401/);
    assert.match(source, /redirecionarLoginNexus\(\)/);
    assert.match(source, /redirecionandoLogin: true/);
    assert.match(source, /sairConsole\(\{ csrfToken: data\?\.csrf_token \}\)/);
    assert.doesNotMatch(source, /auth\/login/);
    assert.doesNotMatch(source, /fetch\.post|fetch\.get|sessionStorage|localStorage|document\.cookie/);
});

test('boot SSO ocorre no application route antes do waitForBoot e aborta a transição no 401', () => {
    const source = codigo(read('app', 'routes', 'application.js'));
    const beforeModel = source.slice(source.indexOf('async beforeModel(transition)'), source.indexOf('afterModel()'));
    const posSetup = beforeModel.indexOf('await this.session.setup();');
    const posGarantir = beforeModel.indexOf('if (!(await this.garantirSessaoNexus(transition))) return;');
    const posWait = beforeModel.indexOf('await this.extensionManager.waitForBoot();');
    assert.ok(posSetup > -1 && posGarantir > posSetup && posWait > posGarantir, 'ordem setup → SSO → waitForBoot');

    const metodo = source.slice(source.indexOf('async garantirSessaoNexus(transition)'), source.indexOf('Remove boot loader'));
    assert.match(metodo, /if \(this\.session\.isAuthenticated\) return true;/);
    assert.match(metodo, /await this\.session\.entrarPeloSsoNexus\(\);/);
    assert.match(metodo, /error\.redirecionandoLogin/);
    assert.match(metodo, /transition\?\.abort\?\.\(\);/);
    assert.match(metodo, /return false;/);
});

test('serviço de sessão autentica pelo authenticator:nexus-console e preserva o deep-link no boot', () => {
    const source = codigo(read('app', 'services', 'session.js'));
    assert.match(source, /import Base from ['"]@fleetbase\/ember-core\/services\/session['"]/);
    assert.match(source, /import \{ NEXUS_CONSOLE_AUTHENTICATOR \} from ['"]\.\.\/utils\/nexus-sso['"]/);
    assert.match(source, /await this\.authenticate\(NEXUS_CONSOLE_AUTHENTICATOR\);/);
    assert.match(source, /handleAuthentication\(\)\s*\{\s*if \(this\.#ssoBoot\) \{\s*return;\s*\}/);
    assert.match(source, /return super\.handleAuthentication\(\.\.\.arguments\);/);
    assert.equal(sso.NEXUS_CONSOLE_AUTHENTICATOR, 'authenticator:nexus-console');
});

test('auth.login virou redirecionamento ao login do Nexus; form e controller próprios foram removidos', () => {
    const route = codigo(read('app', 'routes', 'auth', 'login.js'));
    assert.match(route, /redirecionarLoginNexus\(\{ destino: CONSOLE_ROOT_PATH \}\)/);
    assert.match(route, /transition\?\.abort\?\.\(\)/);
    assert.doesNotMatch(route, /prohibitAuthentication|virtualRouteRedirect|this\.fetch\.post|signup|password/);

    assert.equal(existsSync(join(consoleRoot, 'app', 'controllers', 'auth', 'login.js')), false, 'controller de login próprio removido');
    assert.equal(existsSync(join(consoleRoot, 'app', 'templates', 'auth', 'login.hbs')), false, 'template de login próprio removido');
    assert.equal(existsSync(join(consoleRoot, 'tests', 'unit', 'controllers', 'auth', 'login-test.js')), false, 'teste do form removido');
});

test('nenhum POST de login próprio no app do console e nenhuma referência à sessão em localStorage', () => {
    const arquivos = [
        'app/utils/nexus-sso.js',
        'app/authenticators/nexus-console.js',
        'app/services/session.js',
        'app/services/fetch.js',
        'app/services/current-user.js',
        'app/adapters/application.js',
        'app/routes/application.js',
        'app/routes/auth/login.js',
    ];
    for (const arquivo of arquivos) {
        const source = codigo(read(...arquivo.split('/')));
        assert.doesNotMatch(source, /fetch\.(?:post|get|put|patch|delete|request)\(\s*['"`]auth\/login/, arquivo);
        assert.doesNotMatch(source, /\/console\/auth\/login/, arquivo);
        assert.doesNotMatch(source, /(?:window\.)?(?:localStorage|sessionStorage)\.(?:getItem|setItem|removeItem|clear)|document\.cookie\s*=|indexedDB/i, arquivo);
        assert.doesNotMatch(source, /ember_simple_auth-session/, arquivo);
    }
    const authRoute = codigo(read('app', 'routes', 'auth', 'login.js'));
    assert.doesNotMatch(authRoute, /auth\/login/);
    const escopo = codigo(read('app', 'utils', 'nexus-console-escopo.js'));
    assert.doesNotMatch(escopo, /fetch\.(?:post|get)\(\s*['"`]auth\/login/);
    const installation = codigo(read('app', 'services', 'installation.js'));
    assert.doesNotMatch(installation, /fetch\.(?:post|get)\(\s*['"`]auth\/login/);
});

test('fetch e adapter Ember Data usam cookie + X-CSRF-Token da sessão, sem Authorization nem localStorage', () => {
    const fetchSource = codigo(read('app', 'services', 'fetch.js'));
    assert.match(fetchSource, /import Base from ['"]@fleetbase\/ember-core\/services\/fetch['"]/);
    assert.match(fetchSource, /class FetchService extends Base/);
    assert.match(fetchSource, /getHeaders\(\)\s*\{\s*const headers = super\.getHeaders\(\);\s*delete headers\['Authorization'\];/);
    assert.match(fetchSource, /tokenCsrfDaSessao\(this\.session\?\.data\?\.authenticated\)/);
    assert.match(fetchSource, /headers\['X-CSRF-Token'\] = csrfToken;/);
    assert.doesNotMatch(fetchSource, /localStorage|sessionStorage|document\.cookie/);

    const adapter = codigo(read('app', 'adapters', 'application.js'));
    assert.match(adapter, /import Base from ['"]@fleetbase\/ember-core\/adapters\/application['"]/);
    assert.match(adapter, /class ApplicationAdapter extends Base/);
    assert.match(adapter, /setupHeaders\(\)\s*\{/);
    assert.match(adapter, /headers\['X-CSRF-Token'\] = csrfToken;/);
    assert.doesNotMatch(adapter, /ember_simple_auth-session|localStorage|sessionStorage|Authorization|Bearer/);
});

test('current-user hidrata do contexto SSO sem users/me, auth/organizations nem lookup externo', () => {
    const source = codigo(read('app', 'services', 'current-user.js'));
    assert.match(source, /import Base from ['"]@fleetbase\/ember-core\/services\/current-user['"]/);
    assert.match(source, /import \{ contextoDaSessao \} from ['"]\.\.\/utils\/nexus-sso['"]/);
    assert.match(source, /#aplicarSessaoSso\(\)/);
    assert.match(source, /const contexto = contextoDaSessao\(this\.session\?\.data\?\.authenticated\);/);
    assert.match(source, /load\(\)\s*\{/);
    assert.match(source, /promiseUser\(options = \{\}\)\s*\{/);
    assert.match(source, /this\.user = registro;/);
    assert.match(source, /this\.userSnapshot = \{ \.\.\.registro \};/);
    assert.match(source, /this\.company = \{ id: organizacao\?\.id_publico \|\| null, name: organizacao\?\.nome \|\| null \};/);
    assert.match(source, /super\.setLocale\('pt-BR'\)/);
    assert.doesNotMatch(source, /users\/me|auth\/organizations|loadWhois|lookupUserIp/);
});

test('CI roda o self-test P3.1b e o smoke cobre contexto 200, 401 e ausência de POST de login', () => {
    const ci = readRepo('.github', 'workflows', 'ci.yml');
    assert.match(ci, /node --test [^\n]*tests\/node\/p31b-sso-adapter\.test\.mjs/);

    const smoke = read('scripts', 'smoke-console-boot.mjs');
    assert.match(smoke, /\/api\/v1\/expedicao\/console\/context/);
    assert.match(smoke, /\/console\/auth\/login/);
    assert.match(smoke, /contextStatus === 401/);
    assert.match(smoke, /waitForURL\(\(url\) => url\.pathname === '\/login'/);
    assert.match(smoke, /nexus_session=/);
    assert.match(smoke, /ssoSemPostLoginProprio/);
    assert.match(smoke, /ssoContextoComCookie/);
    assert.match(smoke, /ssoContextoSemBearer/);
    assert.doesNotMatch(smoke, /data-test-login-email'\], \{ state: 'visible'/);
});
