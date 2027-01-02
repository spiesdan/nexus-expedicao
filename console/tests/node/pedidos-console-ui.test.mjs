/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (P4.3 Fase 1 — Pedidos comercial no console). */
// Testes de regressão da tela Pedidos (comercial) no console — Fase 1 leitura:
// contrato de leitura same-origin com o BFF `commercial-orders`, validação e
// montagem de filtros (allowlist), formatadores PT-BR sem fuso do navegador,
// estados de tela, item de menu "Pedidos" e estrutura da rota/templates.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const consoleRoot = join(here, '..', '..');
const repoRoot = join(consoleRoot, '..');
const read = (...partes) => readFileSync(join(consoleRoot, ...partes), 'utf8');

const utilPath = join(consoleRoot, 'app', 'utils', 'nexus-pedidos.js');
const menuPath = join(consoleRoot, 'app', 'utils', 'nexus-pedidos-menu.js');
const listaJsPath = join(consoleRoot, 'app', 'components', 'nexus-pedidos', 'lista.js');
const listaHbsPath = join(consoleRoot, 'app', 'components', 'nexus-pedidos', 'lista.hbs');
const detalheJsPath = join(consoleRoot, 'app', 'components', 'nexus-pedidos', 'detalhe.js');
const detalheHbsPath = join(consoleRoot, 'app', 'components', 'nexus-pedidos', 'detalhe.hbs');
const routeListaPath = join(consoleRoot, 'app', 'routes', 'console', 'pedidos.js');
const routeDetalhePath = join(consoleRoot, 'app', 'routes', 'console', 'pedido.js');
const templateListaPath = join(consoleRoot, 'app', 'templates', 'console', 'pedidos.hbs');
const templateDetalhePath = join(consoleRoot, 'app', 'templates', 'console', 'pedido.hbs');
const cssPath = join(consoleRoot, 'app', 'styles', 'nexus-pedidos.css');

const utilSrc = readFileSync(utilPath, 'utf8');
const menuSrc = readFileSync(menuPath, 'utf8');
const listaJs = readFileSync(listaJsPath, 'utf8');
const listaHbs = readFileSync(listaHbsPath, 'utf8');
const detalheJs = readFileSync(detalheJsPath, 'utf8');
const detalheHbs = readFileSync(detalheHbsPath, 'utf8');
const routeLista = readFileSync(routeListaPath, 'utf8');
const routeDetalhe = readFileSync(routeDetalhePath, 'utf8');
const templateLista = readFileSync(templateListaPath, 'utf8');
const templateDetalhe = readFileSync(templateDetalhePath, 'utf8');
const css = readFileSync(cssPath, 'utf8');
const routerJs = read('app', 'router.js');
const routerMapJs = read('router.map.js');
const appCss = read('app', 'styles', 'app.css');
const flagsService = read('app', 'services', 'nexus-p4209-flags.js');
const ciYml = readFileSync(join(repoRoot, '.github', 'workflows', 'ci.yml'), 'utf8');

const h = await import(`data:text/javascript;base64,${Buffer.from(utilSrc, 'utf8').toString('base64')}`);
const menu = await import(`data:text/javascript;base64,${Buffer.from(menuSrc, 'utf8').toString('base64')}`);

const PEDIDO_ID = '0e0400aa-1111-4000-8000-0000000000a1';

function stubFetch(handler) {
    const original = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url, opts = {}) => {
        const call = {
            url: String(url),
            method: (opts.method || 'GET').toUpperCase(),
            headers: { ...(opts.headers || {}) },
            credentials: opts.credentials,
            cache: opts.cache,
        };
        calls.push(call);
        return handler(call, calls);
    };
    return { calls, restore: () => { globalThis.fetch = original; } };
}

function respostaJson(corpo, status = 200) {
    return {
        ok: status >= 200 && status < 300,
        status,
        async json() {
            return corpo;
        },
    };
}

test('constantes e rótulos PT-BR da tela Pedidos', () => {
    assert.equal(h.PEDIDOS_BFF_BASE, '/api/v1/expedicao-bff/commercial-orders');
    assert.equal(h.PEDIDOS_LIMITE, 200);
    assert.equal(h.PEDIDOS_POR_PAGINA, 50);
    assert.equal(h.CONTRATO_PEDIDOS, 'p43-v1');
    assert.equal(h.TITULO_TELA, 'Pedidos');
    assert.equal(h.rotuloStatus('rascunho'), 'Em orçamento');
    assert.equal(h.rotuloStatus('em_analise'), 'Em análise');
    assert.equal(h.rotuloStatus('aprovado'), 'Aprovado');
    assert.equal(h.rotuloStatus('faturado'), 'Faturado');
    assert.equal(h.rotuloStatus('concluido'), 'Em aberto');
    assert.equal(h.rotuloStatus('expedido'), 'Expedido');
    assert.equal(h.rotuloStatus('entregue'), 'Entregue');
    assert.equal(h.rotuloStatus('cancelado'), 'Cancelado');
    assert.equal(h.rotuloStatus('desconhecido'), '—');
    assert.equal(h.rotuloOrigem('vendedor'), 'Vendedor');
    assert.equal(h.rotuloOrigem('mercos'), 'mercos');
    // Rótulos canônicos de FORMA_DE_PAGAMENTO_LABEL (pedido-fiscal.ts).
    assert.equal(h.ROTULOS_FORMA_PAGAMENTO.a_vista, 'À vista');
    assert.equal(h.rotuloFormaPagamento('a_vista'), 'À vista');
    assert.equal(h.rotuloFormaPagamento('agendado_30'), 'Agendado — 30 dias');
    assert.equal(h.rotuloFormaPagamento('agendado_45'), 'Agendado — 45 dias');
    assert.equal(h.rotuloFormaPagamento(null), '—');
    assert.equal(h.rotuloFormaPagamento('desconhecido'), '—');
    assert.equal(
        h.AVISO_RECORTE,
        'O limite por consulta é de 200 pedidos. Refine os filtros para ver os demais.',
    );
    assert.equal(h.rotuloVendedor({ vendedor_nome: 'Ana Souza', vendedor_user_id: null }), 'Ana Souza');
    assert.equal(h.rotuloVendedor({ vendedor_user_id: PEDIDO_ID }), PEDIDO_ID.slice(0, 8));
    assert.equal(h.numeroDoPedido({ numero: 1234 }), '1234');
    assert.equal(h.numeroDoPedido({ numero_mercos: 'X9' }), 'Mercos X9');
    assert.equal(h.nomeDoCliente({ cliente_nome: '  ' }), 'Sem nome');
});

test('forma de pagamento: rótulos canônicos do Nexus e fallback seguro sem vazar enum cru', () => {
    assert.equal(h.rotuloFormaPagamento('a_vista'), 'À vista');
    assert.equal(h.rotuloFormaPagamento('agendado_30'), 'Agendado — 30 dias');
    assert.equal(h.rotuloFormaPagamento('agendado_45'), 'Agendado — 45 dias');
    assert.equal(h.rotuloFormaPagamento('  a_vista  '), 'À vista');
    assert.equal(h.rotuloFormaPagamento(''), '—');
    assert.equal(h.rotuloFormaPagamento(null), '—');
    assert.equal(h.rotuloFormaPagamento(undefined), '—');
    assert.equal(h.rotuloFormaPagamento('boleto_30'), '—');
    assert.match(detalheJs, /rotuloFormaPagamento\(p\.forma_pagamento\)/);
    assert.doesNotMatch(detalheJs, /formaPagamento:\s*typeof p\.forma_pagamento/);
});

test('validação local dos filtros', () => {
    assert.equal(h.validarFiltrosPedidos({}), null);
    assert.equal(
        h.validarFiltrosPedidos({
            status: 'aprovado',
            origem: 'vendedor',
            vendedor: PEDIDO_ID,
            cidade: 'Canoinhas',
            uf: 'sc',
            de: '2027-01-01',
            ate: '2027-01-31',
            semCidade: false,
            pagina: 1,
            porPagina: 50,
        }),
        null,
    );
    assert.match(h.validarFiltrosPedidos({ status: 'invalido' }), /Status inválido/);
    assert.match(h.validarFiltrosPedidos({ origem: 'outro' }), /Origem inválida/);
    assert.match(h.validarFiltrosPedidos({ uf: 'S1' }), /UF inválida/);
    assert.match(h.validarFiltrosPedidos({ de: '2027-13-40' }), /Data inicial inválida/);
    assert.match(h.validarFiltrosPedidos({ ate: '01/02/2027' }), /Data final inválida/);
    assert.match(h.validarFiltrosPedidos({ de: '2027-02-01', ate: '2027-01-01' }), /data inicial/i);
});

test('montarQueryPedidos usa allowlist e só campos não vazios', () => {
    assert.equal(h.montarQueryPedidos({}), '');
    const qs = h.montarQueryPedidos({
        status: 'aprovado',
        origem: 'vendedor',
        vendedor: PEDIDO_ID,
        cidade: 'Canoinhas',
        uf: 'sc',
        semCidade: true,
        de: '2027-01-01',
        ate: '2027-01-31',
        pagina: 2,
        porPagina: 50,
        organization_id: 'org-hack',
        foo: 'bar',
    });
    const params = new URLSearchParams(qs);
    assert.equal(params.get('status'), 'aprovado');
    assert.equal(params.get('origem'), 'vendedor');
    assert.equal(params.get('vendedor'), PEDIDO_ID);
    assert.equal(params.get('cidade'), 'Canoinhas');
    assert.equal(params.get('uf'), 'SC');
    assert.equal(params.get('sem_cidade'), '1');
    assert.equal(params.get('de'), '2027-01-01');
    assert.equal(params.get('ate'), '2027-01-31');
    assert.equal(params.get('pagina'), '2');
    assert.equal(params.get('por_pagina'), '50');
    assert.equal(params.get('organization_id'), null);
    assert.equal(params.get('foo'), null);
    // Campos inválidos são descartados da query (o servidor valida de novo).
    assert.equal(h.montarQueryPedidos({ status: 'hack', de: 'ontem', porPagina: 9999 }), '');
    // Vendedor é UUID-only: nome/valor não-UUID é descartado, sem derrubar o resto.
    const qsSemUuid = new URLSearchParams(h.montarQueryPedidos({ status: 'aprovado', vendedor: 'Maria Souza' }));
    assert.equal(qsSemUuid.get('vendedor'), null);
    assert.equal(qsSemUuid.get('status'), 'aprovado');
    assert.equal(h.montarQueryPedidos({ vendedor: 'nao-e-uuid' }), '');
});

test('formatadores PT-BR (moeda, data no fuso de São Paulo, endereço)', () => {
    assert.equal(h.formatarMoedaCents(12345).replace(/\u00a0/g, ' '), 'R$ 123,45');
    assert.equal(h.formatarMoedaCents(null), '—');
    // 02/01/2027 02:30 UTC = 01/01/2027 23:30 em America/Sao_Paulo.
    const dataHora = h.formatarDataHora('2027-01-02T02:30:00Z');
    assert.match(dataHora, /01\/01\/2027/);
    assert.match(dataHora, /23:30/);
    assert.match(h.formatarData('2027-01-02T02:30:00Z'), /01\/01\/2027/);
    assert.equal(h.formatarDataHora('sem-data'), '—');
    const linha = h.linhaDaLista({
        id: PEDIDO_ID,
        numero: 10,
        cliente_nome: 'Cliente A',
        status: 'aprovado',
        origem: 'whatsapp',
        vendedor_nome: 'Ana',
        total_cents: 5000,
        moeda: 'BRL',
        created_at: '2027-01-02T02:30:00Z',
    });
    assert.equal(linha.numero, '10');
    assert.equal(linha.statusRotulo, 'Aprovado');
    assert.equal(linha.origemRotulo, 'WhatsApp');
    assert.equal(linha.totalFormatado.replace(/\u00a0/g, ' '), 'R$ 50,00');
    const endereco = h.enderecoDoContato({
        logradouro: 'Rua A',
        numero_end: '10',
        bairro: 'Centro',
        cidade: 'Canoinhas',
        uf: 'SC',
        cep: '89460-000',
    });
    assert.match(endereco, /Rua A, 10/);
    assert.match(endereco, /Canoinhas\/SC/);
    assert.match(endereco, /CEP 89460-000/);
});

test('carregarPedidos: GET same-origin, envelope data, query e erro normalizado', async () => {
    const stub = stubFetch(() =>
        respostaJson({
            data: {
                pedidos: [{ id: PEDIDO_ID, numero: 1 }],
                total: 350,
                pagina: 1,
                por_pagina: 50,
                limite: 200,
                vendedores: [
                    { id: PEDIDO_ID, nome: 'Ana' },
                    { user_id: '22222222-2222-4222-8222-222222222222', nome: 'Bruno Lima', mercos: true },
                ],
                opcoes: { status: ['aprovado'], origens: ['vendedor'] },
            },
        }),
    );
    try {
        const res = await h.carregarPedidos({ status: 'aprovado', pagina: 1, porPagina: 50 });
        assert.equal(stub.calls.length, 1);
        assert.equal(stub.calls[0].url, '/api/v1/expedicao-bff/commercial-orders?status=aprovado&pagina=1&por_pagina=50');
        assert.equal(stub.calls[0].credentials, 'same-origin');
        assert.equal(stub.calls[0].cache, 'no-store');
        assert.equal(stub.calls[0].headers.Accept, 'application/json');
        assert.equal(stub.calls[0].method, 'GET');
        assert.equal(res.total, 350);
        assert.equal(res.limite, 200);
        assert.equal(res.pedidos.length, 1);
        assert.equal(res.vendedores.length, 2);
        // O BFF manda `{ id, nome }`; o util aceita também `{ user_id, nome }`.
        assert.equal(res.vendedores[0].user_id, PEDIDO_ID);
        assert.equal(res.vendedores[0].nome, 'Ana');
        assert.equal(res.vendedores[1].mercos, true);
        assert.deepEqual(res.opcoes.status, ['aprovado']);
    } finally {
        stub.restore();
    }

    // Filtro inválido nem chama o servidor.
    const semChamada = stubFetch(() => respostaJson({ data: {} }));
    try {
        await assert.rejects(() => h.carregarPedidos({ de: '2027-02-01', ate: '2027-01-01' }), (e) => e.status === 422);
        assert.equal(semChamada.calls.length, 0);
    } finally {
        semChamada.restore();
    }

    const stub403 = stubFetch(() => respostaJson({ error: { code: 'forbidden_role' } }, 403));
    try {
        await assert.rejects(
            () => h.carregarPedidos({}),
            (e) => e.status === 403 && e.code === 'forbidden_role' && /permissão/i.test(e.message),
        );
    } finally {
        stub403.restore();
    }

    const stub500 = stubFetch(() => respostaJson({}, 500));
    try {
        await assert.rejects(() => h.carregarPedidos({}), (e) => e.status === 500 && /servidor/i.test(e.message));
    } finally {
        stub500.restore();
    }
});

test('carregarPedido: valida UUID antes de chamar, lê detalhe e totais do servidor', async () => {
    const stubRuim = stubFetch(() => respostaJson({ data: {} }));
    try {
        await assert.rejects(() => h.carregarPedido('nao-e-uuid'), (e) => e.status === 404);
        assert.equal(stubRuim.calls.length, 0);
    } finally {
        stubRuim.restore();
    }

    const stub = stubFetch(() =>
        respostaJson({
            data: {
                pedido: { id: PEDIDO_ID, numero: 77, cliente_nome: 'Cliente B', total_cents: 9900 },
                itens: [{ id: 'i1', produto_nome: 'Produto', quantidade: 2, subtotal_cents: 9900 }],
                contato: {
                    id: 'c1',
                    nome: 'Cliente B',
                    documento: '00.000.000/0001-00',
                    fone: '(47) 3622-7025',
                    email: 'cliente@example.com',
                    cidade: 'Canoinhas',
                    uf: 'SC',
                    endereco: 'Rua A, 10 — Canoinhas/SC',
                },
                totais: { itens: 1, subtotal_cents: 9900, desconto_cents: 0, frete_cents: 0, total_cents: 9900 },
            },
        }),
    );
    try {
        const res = await h.carregarPedido(PEDIDO_ID);
        assert.equal(stub.calls[0].url, `/api/v1/expedicao-bff/commercial-orders/${PEDIDO_ID}`);
        assert.equal(stub.calls[0].credentials, 'same-origin');
        assert.equal(res.pedido.numero, 77);
        assert.equal(res.itens.length, 1);
        assert.equal(res.totais.total_cents, 9900);
        assert.equal(res.contato.nome, 'Cliente B');
        assert.equal(res.contato.endereco, 'Rua A, 10 — Canoinhas/SC');
    } finally {
        stub.restore();
    }

    const stub404 = stubFetch(() => respostaJson({ error: { code: 'not_found' } }, 404));
    try {
        await assert.rejects(() => h.carregarPedido(PEDIDO_ID), (e) => e.status === 404 && /não encontrado/i.test(e.message));
    } finally {
        stub404.restore();
    }

    // Detalhe sem pedido no envelope → 404 uniforme, nunca tela vazia silenciosa.
    const stubVazio = stubFetch(() => respostaJson({ data: { itens: [] } }));
    try {
        await assert.rejects(() => h.carregarPedido(PEDIDO_ID), (e) => e.status === 404);
    } finally {
        stubVazio.restore();
    }
});

test('menu Pedidos: registra item de header no console.pedidos e não duplica', () => {
    const registrados = [];
    const menuService = {
        registerHeaderMenuItem(titulo, route, opcoes) {
            registrados.push({ titulo, route, opcoes });
        },
    };
    const registry = { getRegistry: () => [] };
    const owner = {
        lookup(name) {
            if (name === 'service:universe/registry-service') return registry;
            if (name === 'service:universe/menu-service') return menuService;
            return null;
        },
    };
    menu._resetMenuPedidosParaTeste();
    assert.equal(menu.sincronizarMenuPedidos(owner), true);
    assert.equal(menu.sincronizarMenuPedidos(owner), true);
    assert.equal(registrados.length, 1);
    assert.equal(registrados[0].titulo, 'Pedidos');
    assert.equal(registrados[0].route, 'console.pedidos');
    assert.equal(registrados[0].opcoes.icon, 'file-lines');
    assert.equal(menu.MENU_PEDIDOS.slug, 'pedidos');
    // Sem menu service: não lança e devolve false.
    assert.equal(menu.sincronizarMenuPedidos(null), false);
    // Já existente no registry: não registra de novo.
    menu._resetMenuPedidosParaTeste();
    const jaExiste = {
        lookup(name) {
            if (name === 'service:universe/registry-service') {
                return { getRegistry: () => [{ id: 'pedidos-comerciais', slug: 'pedidos' }] };
            }
            if (name === 'service:universe/menu-service') return menuService;
            return null;
        },
    };
    assert.equal(menu.sincronizarMenuPedidos(jaExiste), true);
    assert.equal(registrados.length, 1);
});

test('rotas (router.js e router.map.js), arquivos de rota e templates existem', () => {
    for (const fonte of [routerJs, routerMapJs]) {
        assert.match(fonte, /this\.route\('pedidos'\);/);
        assert.match(fonte, /this\.route\('pedido', \{ path: 'pedidos\/:id' \}\);/);
        // Pedidos antes do catch-all `virtual` do console (senão `/pedidos` seria engolido).
        const idxPedidos = fonte.indexOf("this.route('pedidos')");
        const idxVirtualConsole = fonte.indexOf("\n        this.route('virtual', { path: '/:slug' });");
        assert.ok(idxVirtualConsole > 0);
        assert.ok(idxPedidos < idxVirtualConsole);
    }
    assert.match(routeLista, /class ConsolePedidosRoute/);
    assert.match(routeDetalhe, /class ConsolePedidoRoute/);
    assert.match(routeDetalhe, /model\(params\)/);
    assert.match(templateLista, /<NexusPedidos::Lista \/>/);
    assert.match(templateDetalhe, /<NexusPedidos::Detalhe @id=\{\{@model\}\} \/>/);
    assert.ok(existsSync(listaJsPath) && existsSync(listaHbsPath) && existsSync(detalheJsPath) && existsSync(detalheHbsPath));
    assert.match(flagsService, /import \{ sincronizarMenuPedidos \} from '\.\.\/utils\/nexus-pedidos-menu';/);
    assert.match(flagsService, /sincronizarMenuPedidos\(getOwner\(this\)\)/);
});

test('UI da lista: filtros, estados carregando/erro/vazio/lista, recorte 200 e paginação', () => {
    assert.match(listaJs, /carregarPedidos\(filtros\)/);
    assert.match(listaJs, /validarFiltrosPedidos\(filtros\)/);
    assert.match(listaJs, /this\.estado = 'carregando'/);
    assert.match(listaJs, /this\.estado = 'erro'/);
    assert.match(listaJs, /this\.estado = 'ok'/);
    assert.match(listaJs, /this\.limite = res\.limite/);
    assert.match(listaHbs, /data-test-pedidos-carregando/);
    assert.match(listaHbs, /data-test-pedidos-erro/);
    assert.match(listaHbs, /data-test-pedidos-tentar/);
    assert.match(listaHbs, /data-test-pedidos-vazio/);
    assert.match(listaHbs, /data-test-pedidos-tabela/);
    assert.match(listaHbs, /@route="console\.pedido" @model=\{\{pedido\.id\}\}/);
    // Linha inteira clica no detalhe via link esticado no LinkTo do número.
    assert.match(listaHbs, /<tr class="nexus-pedidos-linha" data-test-pedidos-linha=\{\{pedido\.id\}\}>/);
    assert.match(
        listaHbs,
        /<LinkTo @route="console\.pedido" @model=\{\{pedido\.id\}\} class="nexus-pedidos-link" data-test-pedidos-abrir=\{\{pedido\.id\}\}>\{\{pedido\.numero\}\}<\/LinkTo>/,
    );
    assert.doesNotMatch(listaHbs, /<tr[^>]*\bonclick\b/i);
    assert.match(listaHbs, /data-test-pedidos-total/);
    assert.match(listaHbs, /data-test-pedidos-aviso-recorte/);
    // Aviso de recorte não duplica o texto dentro do resumo "Mostrando N de T".
    const textoRecorteSrc = listaJs.match(/get textoRecorte\(\) \{[\s\S]*?\n    \}/)?.[0] ?? '';
    assert.ok(textoRecorteSrc.length > 0);
    assert.doesNotMatch(textoRecorteSrc, /limite de|refine/i);
    assert.match(listaJs, /AVISO_RECORTE/);
    assert.match(listaJs, /get textoAvisoRecorte\(\) \{\s*return AVISO_RECORTE;/);
    assert.match(listaHbs, /data-test-pedidos-aviso-recorte>\{\{this\.textoAvisoRecorte\}\}<\/p>/);
    assert.doesNotMatch(listaHbs, /O limite por consulta é de 200 pedidos/);
    assert.match(listaHbs, /data-test-pedidos-anterior/);
    assert.match(listaHbs, /data-test-pedidos-proxima/);
    // Filtros com label associado (for/id) e sem campo de tenant.
    for (const id of ['status', 'origem', 'vendedor', 'de', 'ate', 'cidade', 'uf', 'sem-cidade']) {
        assert.match(listaHbs, new RegExp(`for="nexus-pedidos-${id}"`));
    }
    assert.doesNotMatch(listaHbs, /organization|tenant|company/i);
});

test('UI do detalhe: voltar, itens, totais do servidor, 404 uniforme e erro com retry', () => {
    assert.match(detalheJs, /carregarPedido\(this\.args\?\.id\)/);
    // Contato projetado pelo BFF (`nome`, `documento`, `fone`, `endereco`) e fallback ao contato cru.
    for (const campo of ['c.nome', 'c.documento', 'c.fone', 'c.endereco', 'c.cnpj', 'c.phone_number']) {
        assert.ok(detalheJs.includes(campo), `detalhe.js deve tratar ${campo}`);
    }
    assert.match(detalheJs, /this\.estado = 'erro'/);
    // forma_pagamento sai rotulada pelo mapa canônico, nunca crua no detalhe.
    assert.match(detalheJs, /import \{[\s\S]*?rotuloFormaPagamento,[\s\S]*?\} from '\.\.\/\.\.\/utils\/nexus-pedidos';/);
    assert.match(detalheJs, /formaPagamento: rotuloFormaPagamento\(p\.forma_pagamento\)/);
    assert.doesNotMatch(detalheJs, /formaPagamento:\s*typeof p\.forma_pagamento/);
    assert.match(detalheHbs, /@route="console\.pedidos"/);
    assert.match(detalheHbs, /data-test-pedido-voltar/);
    assert.match(detalheHbs, /data-test-pedido-nao-encontrado/);
    assert.match(detalheHbs, /data-test-pedido-erro/);
    assert.match(detalheHbs, /data-test-pedido-tentar/);
    assert.match(detalheHbs, /data-test-pedido-itens/);
    assert.match(detalheHbs, /data-test-pedido-forma-pagamento>\{\{this\.pedidoView\.formaPagamento\}\}<\/dd>/);
    assert.match(detalheHbs, /data-test-pedido-total/);
    assert.match(detalheHbs, /data-test-pedido-sem-itens/);
});

test('acessibilidade: foco no erro/resultado ao concluir ações e seta decorativa aria-hidden', () => {
    // Containers de estado que recebem foco programático nascem focáveis por script.
    assert.match(listaHbs, /class="nexus-pedidos-alert is-critical" role="alert" tabindex="-1" data-test-pedidos-erro>/);
    assert.match(listaHbs, /class="nexus-pedidos-vazio" role="status" tabindex="-1" data-test-pedidos-vazio>/);
    assert.match(listaHbs, /class="nexus-pedidos-meta" role="status" tabindex="-1" data-test-pedidos-total>/);
    assert.match(detalheHbs, /class="nexus-pedidos-alert is-critical" role="alert" tabindex="-1" data-test-pedido-erro>/);
    assert.match(detalheHbs, /class="nexus-pedidos-vazio" role="status" tabindex="-1" data-test-pedido-nao-encontrado>/);
    assert.match(detalheHbs, /<h1 class="nexus-pedidos-title" tabindex="-1" data-test-pedido-numero>/);
    // Cada estado do detalhe tem seu h1 (carregando, erro, 404 e ok).
    assert.match(detalheHbs, /<h1 class="nexus-pedidos-title" data-test-pedido-carregando-titulo>Carregando pedido…<\/h1>/);
    assert.match(detalheHbs, /<h1 class="nexus-pedidos-title" data-test-pedido-erro-titulo>Não foi possível carregar o pedido\.<\/h1>/);
    assert.match(detalheHbs, /<h1 class="nexus-pedidos-title" data-test-pedido-nao-encontrado-titulo>Pedido não encontrado<\/h1>/);
    // Seta é decorativa: fica fora do nome acessível do link Voltar.
    assert.match(detalheHbs, /data-test-pedido-voltar><span aria-hidden="true">←<\/span> Voltar para pedidos<\/LinkTo>/);
    // Lista: erro foca o alerta; filtrar/limpar/paginar/retry concluídos focam resumo ou vazio.
    assert.match(listaJs, /import \{ next \} from '@ember\/runloop';/);
    assert.match(listaJs, /this\._focarErro\(\);/);
    assert.match(listaJs, /focarContainer\('\[data-test-pedidos-erro\]'\)/);
    assert.match(listaJs, /if \(!focarContainer\('\[data-test-pedidos-vazio\]'\)\) focarContainer\('\[data-test-pedidos-total\]'\);/);
    assert.equal((listaJs.match(/carregar\(\{ focarResultado: true \}\)/g) ?? []).length, 5);
    // Detalhe: erro/404 focam o container do estado; retry concluído foca o título.
    assert.match(detalheJs, /import \{ next \} from '@ember\/runloop';/);
    assert.match(detalheJs, /this\._focarErro\(\);/);
    assert.match(detalheJs, /this\.naoEncontrado \? '\[data-test-pedido-nao-encontrado\]' : '\[data-test-pedido-erro\]'/);
    assert.match(detalheJs, /focarContainer\('\[data-test-pedido-numero\]'\)/);
    assert.equal((detalheJs.match(/carregar\(\{ focarResultado: true \}\)/g) ?? []).length, 1);
});

test('rolagem do corpo, foco visível e linha inteira clicável com alvo de 44px no mobile', () => {
    for (const [nome, fonte] of [
        ['pedidos.hbs', templateLista],
        ['pedido.hbs', templateDetalhe],
    ]) {
        assert.match(fonte, /<Layout::Section::Body class="nexus-pedidos-body" tabindex="0"/, `${nome} deve permitir foco/rolagem por teclado`);
    }
    assert.match(css, /\.nexus-pedidos-body\s*\{[^}]*overflow-y:\s*auto;[^}]*\}/s);
    assert.match(css, /\.nexus-pedidos-body:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--fb-focus\);[^}]*\}/s);
    // Link esticado: um único LinkTo por linha, ::after cobre a linha posicionada.
    assert.equal((listaHbs.match(/<LinkTo @route="console\.pedido"/g) ?? []).length, 1);
    assert.doesNotMatch(listaHbs, /<tr[^>]*(onclick|tabindex|role=)/i);
    assert.match(css, /\.nexus-pedidos-tabela tbody tr\s*\{[^}]*position:\s*relative;[^}]*\}/s);
    assert.match(css, /\.nexus-pedidos-link::after\s*\{[^}]*position:\s*absolute;[^}]*inset:\s*0;[^}]*\}/s);
    assert.match(css, /\.nexus-pedidos-tabela tbody tr:focus-within\s*\{[^}]*outline:\s*2px solid var\(--fb-focus\);[^}]*\}/s);
    const mobile = css.match(/@media \(width <= 1023px\)\s*\{([\s\S]*?)\n\}/);
    assert.ok(mobile, 'deve existir breakpoint de 1023px');
    assert.match(mobile[1], /\.nexus-pedidos-link\s*\{[^}]*min-width:\s*44px;[^}]*\}/s);
    assert.match(mobile[1], /\.nexus-pedidos-link\s*\{[^}]*min-height:\s*44px;[^}]*\}/s);
});

test('segurança da UI: sem HTML cru com dado de API, sem iframe, CSS com tokens --fb-*', () => {
    for (const [nome, fonte] of [
        ['lista.hbs', listaHbs],
        ['detalhe.hbs', detalheHbs],
        ['pedidos.hbs', templateLista],
        ['pedido.hbs', templateDetalhe],
    ]) {
        assert.doesNotMatch(fonte, /\{\{\{/, `${nome} não pode usar triplo mustache (XSS)`);
        assert.doesNotMatch(fonte, /<iframe/i, `${nome} não pode embutir iframe`);
        assert.doesNotMatch(fonte, /javascript:/i, `${nome} não pode ter URL javascript:`);
    }
    assert.match(appCss, /@import 'nexus-pedidos\.css';/);
    assert.match(css, /var\(--fb-text\)/);
    assert.match(css, /var\(--fb-border\)/);
    assert.match(css, /\.nexus-pedidos-tabela/);
    assert.match(css, /:focus-visible/);
    // B4: corpo standalone rola (lista longa/detalhe extenso não ficam cortados).
    assert.match(css, /\.nexus-pedidos-body\s*\{[^}]*overflow-y:\s*auto;[^}]*\}/s);
    // B3: linha inteira abre o detalhe pelo link esticado; wrapper rolável tem foco visível.
    assert.match(css, /\.nexus-pedidos-tabela tbody tr\s*\{[^}]*position:\s*relative;[^}]*\}/s);
    assert.match(css, /\.nexus-pedidos-link::after\s*\{[^}]*position:\s*absolute;[^}]*inset:\s*0;/s);
    assert.match(css, /\.nexus-pedidos-tabela-wrap:focus-visible/);
    assert.match(css, /\.nexus-pedidos-campo\.is-check input:focus-visible\s*,[\s\S]*?outline:\s*2px solid var\(--fb-focus\)/);
    // Design B3: alvos >=44px em telas <=1023px (inputs, botões, check 44x44, voltar e link).
    const mobileStart = css.indexOf('@media (width <= 1023px)');
    assert.ok(mobileStart >= 0, 'media query de 1023px presente');
    const mobileEnd = css.indexOf('@media (width <= 640px)', mobileStart);
    const mobileCss = css.slice(mobileStart, mobileEnd > mobileStart ? mobileEnd : undefined);
    for (const seletor of [
        '.nexus-pedidos-input',
        '.nexus-pedidos-btn',
        '.nexus-pedidos-campo.is-check',
        '.nexus-pedidos-campo.is-check input',
        '.nexus-pedidos-voltar',
        '.nexus-pedidos-link',
    ]) {
        assert.ok(mobileCss.includes(seletor), `media <=1023px deve cobrir ${seletor}`);
    }
    assert.match(mobileCss, /min-height:\s*44px;/);
    assert.match(mobileCss, /min-width:\s*44px;/);
    assert.match(mobileCss, /\.nexus-pedidos-campo\.is-check input\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px;/s);
    // Nada de token/segredo no bundle do console.
    assert.doesNotMatch(utilSrc + listaJs + detalheJs, /EXPEDICAO_.*SECRET|service_role|Bearer\s/);
    assert.doesNotMatch(utilSrc + listaJs + detalheJs, /console\.(log|error|warn)\(/);
});

test('CI roda o teste node da tela Pedidos', () => {
    assert.match(ciYml, /tests\/node\/pedidos-console-ui\.test\.mjs/);
});
