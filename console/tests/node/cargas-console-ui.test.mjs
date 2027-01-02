/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (Cargas F1 leitura + mapa/rota no console). */
// Testes de regressão das telas Cargas do console (contrato cargas-f1-v1):
// cliente GET same-origin, validação/allowlist de filtros, rótulos PT-BR,
// formatadores (data no fuso de SP, moeda, distância/duração), URL do mapa
// same-origin, normalização de lista/detalhe/rota/endereços, geometria salva,
// menu Cargas, rotas/templates/hooks, painel P4.1 portado para o app, CSS só
// tokens --fb-* (com a cor rgb da amostra da rota), segurança e CI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const consoleRoot = join(here, '..', '..');
const repoRoot = join(consoleRoot, '..');
const read = (...partes) => readFileSync(join(consoleRoot, ...partes), 'utf8');

const utilPath = join(consoleRoot, 'app', 'utils', 'nexus-cargas.js');
const menuPath = join(consoleRoot, 'app', 'utils', 'nexus-cargas-menu.js');
const listaJsPath = join(consoleRoot, 'app', 'components', 'nexus-cargas', 'lista.js');
const listaHbsPath = join(consoleRoot, 'app', 'components', 'nexus-cargas', 'lista.hbs');
const detalheJsPath = join(consoleRoot, 'app', 'components', 'nexus-cargas', 'detalhe.js');
const detalheHbsPath = join(consoleRoot, 'app', 'components', 'nexus-cargas', 'detalhe.hbs');
const routeListaPath = join(consoleRoot, 'app', 'routes', 'console', 'cargas.js');
const routeDetalhePath = join(consoleRoot, 'app', 'routes', 'console', 'carga.js');
const templateListaPath = join(consoleRoot, 'app', 'templates', 'console', 'cargas.hbs');
const templateDetalhePath = join(consoleRoot, 'app', 'templates', 'console', 'carga.hbs');
const cssPath = join(consoleRoot, 'app', 'styles', 'nexus-cargas.css');
const p41PanelJsPath = join(consoleRoot, 'app', 'components', 'nexus-p41', 'panel.js');
const p41PanelHbsPath = join(consoleRoot, 'app', 'components', 'nexus-p41', 'panel.hbs');
const p41HelperPath = join(consoleRoot, 'app', 'utils', 'nexus-p41.js');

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

const CARGA_ID = '0e0400aa-1111-4000-8000-0000000000a1';
const MANIFEST_ID = 'm0000000-0000-4000-8000-0000000000a1';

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
    return {
        calls,
        restore: () => {
            globalThis.fetch = original;
        },
    };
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

test('constantes, rótulos PT-BR e formatadores (data em SP, moeda, distância/duração)', () => {
    assert.equal(h.CARGAS_BFF_BASE, '/api/v1/expedicao-bff/cargas');
    assert.equal(h.CARGAS_LIMITE, 200);
    assert.equal(h.CARGAS_POR_PAGINA, 50);
    assert.equal(h.CARGAS_POR_PAGINA_MAX, 100);
    assert.equal(h.CONTRATO_CARGAS, 'cargas-f1-v1');
    assert.equal(h.TITULO_TELA, 'Cargas');
    assert.equal(h.SUBTITULO_TELA, 'Cargas da organização (somente leitura).');
    assert.equal(h.AVISO_RECORTE_CARGAS, 'O limite por consulta é de 200 cargas. Refine os filtros para ver as demais.');
    assert.deepEqual(h.STATUS_DA_CARGA, ['montando', 'em_rota', 'concluida', 'cancelada']);

    assert.equal(h.rotuloStatusCarga('montando'), 'Montando');
    assert.equal(h.rotuloStatusCarga('em_rota'), 'Em rota');
    assert.equal(h.rotuloStatusCarga('concluida'), 'Concluída');
    assert.equal(h.rotuloStatusCarga('cancelada'), 'Cancelada');
    assert.equal(h.rotuloStatusCarga('desconhecido'), 'Situação não informada');
    assert.equal(h.tomStatusCarga('montando'), 'is-warn');
    assert.equal(h.tomStatusCarga('em_rota'), 'is-info');
    assert.equal(h.tomStatusCarga('concluida'), 'is-ok');
    assert.equal(h.tomStatusCarga('cancelada'), 'is-critical');
    assert.equal(h.tomStatusCarga('x'), 'is-neutral');
    assert.equal(h.rotuloNaCarga('na_carga'), 'Na carga');
    assert.equal(h.rotuloNaCarga('em_atendimento'), 'Em atendimento');
    assert.equal(h.rotuloNaCarga('entregue'), 'Entregue');
    assert.equal(h.rotuloNaCarga('devolvido'), 'Devolvido');
    assert.equal(h.rotuloNaCarga('sumiu'), 'Situação não informada');
    assert.equal(h.rotuloPrecisao('porta'), 'Porta');
    assert.equal(h.rotuloPrecisao('pino_confirmado'), 'Pino confirmado');
    assert.equal(h.rotuloFonte('google_maps'), 'Google Maps');
    assert.equal(h.rotuloFonte('openstreetmap'), 'OpenStreetMap');
    assert.equal(h.numeroDaCarga(3), 'Carga 003');
    assert.equal(h.numeroDaCarga('12'), 'Carga 012');

    assert.equal(h.formatarCentavos(123456).replace(/\u00a0/g, ' '), 'R$ 1.234,56');
    assert.equal(h.formatarCentavos(null), '—');
    const dataHora = h.formatarDataHora('2027-01-02T02:30:00Z');
    assert.match(dataHora, /01\/01\/2027/);
    assert.match(dataHora, /23:30/);
    assert.equal(h.formatarDataHora('torto'), '—');
    assert.equal(h.formatarDistancia(null), '—');
    assert.equal(h.formatarDistancia(950), '950 m');
    assert.equal(h.formatarDistancia(12500), '12,5 km');
    assert.equal(h.formatarDuracao(45), '45 s');
    assert.equal(h.formatarDuracao(3600), '1 h 0 min');
    assert.equal(h.formatarDuracao(3900), '1 h 5 min');

    const linha = h.linhaDaListaCarga({
        id: CARGA_ID,
        numero: 3,
        status: 'em_rota',
        placa: 'ABC1D23',
        veiculo_tipo: 'VUC',
        motorista_nome: 'Ana',
        created_at: '2027-01-02T02:30:00Z',
    });
    assert.equal(linha.numero, 'Carga 003');
    assert.equal(linha.statusRotulo, 'Em rota');
    assert.equal(linha.statusTom, 'is-info');
    assert.equal(linha.placa, 'ABC1D23');
    assert.equal(linha.veiculoTipo, 'VUC');
    assert.equal(linha.motorista, 'Ana');
    assert.match(linha.criadaEm, /01\/01\/2027/);
    const vazia = h.linhaDaListaCarga({});
    assert.equal(vazia.placa, '—');
    assert.equal(vazia.motorista, '—');
    assert.equal(vazia.criadaEm, '—');
});

test('validação local e query em allowlist (status, de, ate, busca númerica, paginação)', () => {
    assert.equal(h.validarFiltrosCargas({}), null);
    assert.equal(h.validarFiltrosCargas({ status: 'em_rota', de: '2027-01-01', ate: '2027-01-31', busca: 'Carga 003', pagina: 1, porPagina: 50 }), null);
    for (const busca of ['3', '003', '#3', 'Carga 003', 'carga 3', ' 12 ']) {
        assert.equal(h.validarFiltrosCargas({ busca }), null, busca);
    }
    assert.match(h.validarFiltrosCargas({ status: 'x' }), /Status inválido/);
    assert.match(h.validarFiltrosCargas({ de: '2027-13-40' }), /Data inicial inválida/);
    assert.match(h.validarFiltrosCargas({ ate: '01/02/2027' }), /Data final inválida/);
    assert.equal(h.validarFiltrosCargas({ de: '2027-02-01', ate: '2027-01-01' }), 'A data inicial não pode ser depois da data final.');
    for (const busca of ['abc', '0', '000', '1234567890', 'Carga', '#']) {
        assert.equal(h.validarFiltrosCargas({ busca }), 'Informe o número da carga (1 a 9 dígitos).', busca);
    }

    assert.equal(h.montarQueryCargas({}), '');
    const qs = h.montarQueryCargas({
        status: 'em_rota',
        de: '2027-01-01',
        ate: '2027-01-31',
        busca: 'Carga 003',
        pagina: 2,
        porPagina: 50,
        organization_id: 'org-hack',
        foo: 'bar',
    });
    const params = new URLSearchParams(qs);
    assert.equal(params.get('status'), 'em_rota');
    assert.equal(params.get('de'), '2027-01-01');
    assert.equal(params.get('ate'), '2027-01-31');
    assert.equal(params.get('busca'), 'Carga 003');
    assert.equal(params.get('pagina'), '2');
    assert.equal(params.get('por_pagina'), '50');
    assert.equal(params.get('organization_id'), null);
    assert.equal(params.get('foo'), null);
    // Valores inválidos são descartados (o servidor valida de novo).
    assert.equal(h.montarQueryCargas({ status: 'hack', de: 'ontem', busca: 'abc', porPagina: 9999 }), '');
});

test('normalização de lista, detalhe, rota e endereços (envelope data + defaults seguros)', () => {
    const lista = h.normalizarListaCargas({
        data: {
            cargas: [{ id: CARGA_ID, numero: 3, status: 'montando' }],
            total: 237,
            pagina: 1,
            por_pagina: 50,
            limite: 200,
            opcoes: { status: ['montando', 'em_rota', 'invalido'] },
        },
    });
    assert.equal(lista.total, 237);
    assert.equal(lista.limite, 200);
    assert.equal(lista.cargas.length, 1);
    assert.deepEqual(lista.opcoes.status, ['montando', 'em_rota']);
    const fallback = h.normalizarListaCargas({});
    assert.equal(fallback.total, 0);
    assert.deepEqual(fallback.opcoes.status, h.STATUS_DA_CARGA);

    const detalhe = h.normalizarDetalheCarga({
        data: {
            carga: { id: CARGA_ID, numero: 3, status: 'em_rota' },
            itens: [{ id: 'i1', order_id: 'o1', status: 'na_carga', pedido: { numero: 10, cliente_nome: 'Cliente A', total_cents: 12345 } }],
            resumo: { total_pedidos: 1 },
            rota: { versao: 4, distancia_m: 12500, duracao_s: 3900, tem_geometria: true },
            publicacao: { status: 'em_rota', primeira_publicacao: false },
        },
    });
    assert.equal(detalhe.carga.numero, 3);
    assert.equal(detalhe.itens.length, 1);
    assert.equal(detalhe.resumo.total_pedidos, 1);
    assert.equal(detalhe.resumo.na_carga, 0);
    assert.equal(detalhe.rota.versao, 4);
    assert.equal(detalhe.rota.distancia_m, 12500);
    assert.equal(detalhe.rota.duracao_s, 3900);
    assert.equal(detalhe.publicacao.status, 'em_rota');

    const rota = h.normalizarRotaCarga({
        data: {
            carga: {
                id: CARGA_ID,
                rota_geojson: {
                    geometria: [
                        [-50.0, -26.0],
                        [-50.1, -26.1],
                    ],
                },
            },
            paradas: [{ destination_id: 'd1', cliente: 'Cliente A', pedidos: [{ numero: 10 }], total_cents: 12345 }],
            itens: [],
            ultima_posicao: { latitude: -26, longitude: -50 },
            rota_versao: 4,
            gps_sem_sinal_minutos: 5,
            historico_rotas: [{ versao: 4 }],
        },
    });
    assert.equal(rota.paradas.length, 1);
    assert.equal(rota.rotaVersao, 4);
    assert.equal(rota.ultimaPosicao.latitude, -26);

    const enderecos = h.normalizarEnderecosCarga({
        data: {
            total: 3,
            itens: [
                {
                    destination_id: 'd1',
                    order_ids: ['o1'],
                    endereco: {
                        endereco: 'Rua A, 10',
                        latitude: -26.1,
                        longitude: -50.1,
                        fonte: 'cnefe',
                        precisao: 'porta',
                        mapa: { provedor: 'osm', degradado: true, motivo_degradacao: 'Sem chave', atribuicao: '© OpenStreetMap contributors' },
                        entrada_confirmada_em: '2027-01-02T10:00:00Z',
                    },
                },
                { destination_id: 'd2', order_ids: [], endereco: { endereco: 'Rua B, 20', latitude: null, longitude: null } },
                { destination_id: 'd3', order_ids: ['o3'], endereco: { endereco: 'Rua C, 30', latitude: -26.3, longitude: -50.3 } },
            ],
        },
    });
    assert.equal(enderecos.total, 3);
    assert.deepEqual(
        enderecos.itens.map((i) => i.numero),
        [1, 2, 3]
    );
    assert.equal(enderecos.itens[0].endereco.fonte, 'cnefe');
    assert.equal(enderecos.itens[0].endereco.mapa.degradado, true);
    assert.equal(enderecos.itens[1].endereco.latitude, null);
    assert.equal(h.mapaDaCarga(enderecos).atribuicao, '© OpenStreetMap contributors');
    assert.equal(h.mapaDaCarga(enderecos).degradado, true);
});

test('geometria salva: só ≥2 pontos válidos desenha rota (não basta tem_geometria)', () => {
    const valida = {
        carga: {
            rota_geojson: {
                geometria: [
                    [-50, -26],
                    [-50.1, -26.1],
                ],
            },
        },
    };
    assert.equal(h.geometriaDaRota(valida), true);
    assert.equal(h.geometriaDaRota({ carga: { rota_geojson: { geometria: [[-50, -26]] } } }), false);
    assert.equal(h.geometriaDaRota({ carga: { rota_geojson: { geometria: [] } } }), false);
    assert.equal(h.geometriaDaRota({ carga: { rota_geojson: { geometria: [null, ['x', 1]] } } }), false);
    assert.equal(
        h.geometriaDaRota({
            carga: {
                rota_geojson: {
                    geometria: [
                        [-50, -26],
                        ['x', -26],
                    ],
                },
            },
        }),
        false
    );
    assert.equal(h.geometriaDaRota({ carga: { rota_geojson: null } }), false);
    assert.equal(h.geometriaDaRota({ carga: {} }), false);
    assert.equal(h.geometriaDaRota(null), false);
    // `tem_geometria` verdadeiro sem geometria válida não engana a UI.
    assert.equal(h.geometriaDaRota({ carga: { rota_geojson: { geometria: [] } }, rota: { tem_geometria: true } }), false);
    // Objeto {lng, lat} também é aceito (robustez), e o contrato [lng, lat] é o principal.
    assert.equal(
        h.geometriaDaRota({
            carga: {
                rota_geojson: {
                    geometria: [
                        { lng: -50, lat: -26 },
                        { lng: -50.1, lat: -26.1 },
                    ],
                },
            },
        }),
        true
    );
});

test('cliente GET: lista com query/allowlist, detalhe, rota, endereços e erros normalizados', async () => {
    const stub = stubFetch(() =>
        respostaJson({
            data: {
                cargas: [{ id: CARGA_ID, numero: 3, status: 'em_rota' }],
                total: 60,
                pagina: 1,
                por_pagina: 50,
                limite: 200,
                opcoes: { status: ['montando', 'em_rota', 'concluida', 'cancelada'] },
            },
        })
    );
    try {
        const res = await h.carregarCargas({ status: 'em_rota', pagina: 1, porPagina: 50 });
        assert.equal(stub.calls.length, 1);
        assert.equal(stub.calls[0].url, '/api/v1/expedicao-bff/cargas?status=em_rota&pagina=1&por_pagina=50');
        assert.equal(stub.calls[0].method, 'GET');
        assert.equal(stub.calls[0].credentials, 'same-origin');
        assert.equal(stub.calls[0].cache, 'no-store');
        assert.equal(stub.calls[0].headers.Accept, 'application/json');
        assert.equal(res.total, 60);
        assert.equal(res.cargas.length, 1);
    } finally {
        stub.restore();
    }

    // Filtro inválido nem chama o servidor.
    const semChamada = stubFetch(() => respostaJson({ data: {} }));
    try {
        await assert.rejects(
            () => h.carregarCargas({ de: '2027-02-01', ate: '2027-01-01' }),
            (e) => e.status === 422 && /data inicial/i.test(e.message)
        );
        assert.equal(semChamada.calls.length, 0);
    } finally {
        semChamada.restore();
    }

    // 404 da lista (BFF indisponível): status 404 para a tela mostrar o estado próprio.
    const stub404Lista = stubFetch(() => respostaJson({ error: { code: 'not_found', message: 'Carga não encontrada.' } }, 404));
    try {
        await assert.rejects(
            () => h.carregarCargas({}),
            (e) => e.status === 404 && e.code === 'not_found'
        );
    } finally {
        stub404Lista.restore();
    }
    for (const [status, code, regex] of [
        [401, 'unauthenticated', /sessão/i],
        [403, 'forbidden_role', /permissão/i],
        [422, 'validacao', /filtros/i],
        [429, 'rate_limited', /Muitas consultas/i],
        [500, 'internal_error', /servidor/i],
    ]) {
        const stubErro = stubFetch(() => respostaJson({ error: { code } }, status));
        try {
            await assert.rejects(
                () => h.carregarCargas({}),
                (e) => e.status === status && regex.test(e.message),
                String(status)
            );
        } finally {
            stubErro.restore();
        }
    }

    // Detalhe: aceita UUID Nexus e id de correspondência; id inválido nem chama o servidor.
    const stubDetalhe = stubFetch((call) => {
        if (call.url.endsWith('/rota')) return respostaJson({ data: { carga: { id: CARGA_ID }, paradas: [] } });
        if (call.url.endsWith('/enderecos')) return respostaJson({ data: { total: 0, itens: [] } });
        return respostaJson({
            data: {
                carga: { id: CARGA_ID, numero: 3, status: 'em_rota' },
                itens: [],
                resumo: { total_pedidos: 0 },
                rota: { versao: 1 },
                publicacao: {},
            },
        });
    });
    try {
        const det = await h.carregarCarga(CARGA_ID);
        assert.equal(det.carga.id, CARGA_ID);
        assert.equal(stubDetalhe.calls[0].url, `/api/v1/expedicao-bff/cargas/${CARGA_ID}`);
        await h.carregarRotaCarga(MANIFEST_ID);
        const rotaCall = stubDetalhe.calls.find((c) => c.url.endsWith(`${MANIFEST_ID}/rota`));
        assert.ok(rotaCall, 'id de correspondência manifest_... vai literal na rota');
        await h.carregarEnderecosCarga(CARGA_ID);
        const endCall = stubDetalhe.calls.find((c) => c.url.endsWith(`${CARGA_ID}/enderecos`));
        assert.ok(endCall, 'enderecos same-origin');
    } finally {
        stubDetalhe.restore();
    }
    const semCall = stubFetch(() => respostaJson({ data: {} }));
    try {
        for (const invalido of ['', 'a/b', '../x', 'x y', null, 'a'.repeat(201)]) {
            await assert.rejects(
                () => h.carregarCarga(invalido),
                (e) => e.status === 404
            );
        }
        assert.equal(semCall.calls.length, 0);
    } finally {
        semCall.restore();
    }

    const stub404 = stubFetch(() => respostaJson({ error: { code: 'not_found', message: 'Carga não encontrada.' } }, 404));
    try {
        await assert.rejects(
            () => h.carregarCarga(CARGA_ID),
            (e) => e.status === 404 && /não encontrada/i.test(e.message)
        );
    } finally {
        stub404.restore();
    }

    // Detalhe sem carga no envelope → 404 uniforme, nunca tela vazia silenciosa.
    const stubVazio = stubFetch(() => respostaJson({ data: { itens: [] } }));
    try {
        await assert.rejects(
            () => h.carregarCarga(CARGA_ID),
            (e) => e.status === 404
        );
    } finally {
        stubVazio.restore();
    }
});

test('URL do mapa same-origin, sem chave/URL externa no cliente', () => {
    assert.equal(h.urlDoMapaCarga(CARGA_ID), `/api/v1/expedicao-bff/cargas/${CARGA_ID}/mapa`);
    assert.equal(h.urlDoMapaCarga(MANIFEST_ID), `/api/v1/expedicao-bff/cargas/${MANIFEST_ID}/mapa`);
    assert.equal(h.urlDoMapaCarga('a/b'), null);
    assert.equal(h.urlDoMapaCarga(''), null);
    for (const fonte of [utilSrc, listaJs, detalheJs]) {
        assert.doesNotMatch(fonte, /maps\.googleapis\.com|googleapis\.com\/maps|maps\.google\.com/i);
        assert.doesNotMatch(fonte, /AIza[0-9A-Za-z_-]{10,}|EXPEDICAO_GOOGLE_MAPS_SERVER_KEY/);
        assert.doesNotMatch(fonte, /EXPEDICAO_.*SECRET|service_role|Bearer\s/);
        assert.doesNotMatch(fonte, /console\.(log|error|warn)\(/);
        assert.doesNotMatch(fonte, /https?:\/\//i);
    }
    for (const fonte of [listaHbs, detalheHbs, templateLista, templateDetalhe]) {
        assert.doesNotMatch(fonte, /https?:\/\//i);
        assert.doesNotMatch(fonte, /maps\.googleapis|googleapis\.com\/maps/i);
        assert.doesNotMatch(fonte, /<script/i);
    }
});

test('UI da lista: filtros, estados, 404 indisponível, vazio com/sem filtro, paginação e hooks (C-01)', () => {
    for (const hook of [
        'data-test-nexus-cargas="lista"',
        'data-test-cargas-titulo',
        'data-test-cargas-subtitulo',
        'data-test-cargas-filtros',
        'data-test-cargas-status',
        'data-test-cargas-de',
        'data-test-cargas-ate',
        'data-test-cargas-busca',
        'data-test-cargas-filtrar',
        'data-test-cargas-limpar',
        'data-test-cargas-erro-filtro',
        'data-test-cargas-carregando',
        'data-test-cargas-erro',
        'data-test-cargas-tentar',
        'data-test-cargas-vazio',
        'data-test-cargas-total',
        'data-test-cargas-tabela',
        'data-test-cargas-linha',
        'data-test-cargas-abrir',
        'data-test-cargas-aviso-recorte',
        'data-test-cargas-paginacao',
        'data-test-cargas-anterior',
        'data-test-cargas-pagina',
        'data-test-cargas-proxima',
    ]) {
        assert.ok(listaHbs.includes(hook), `hook ausente na lista: ${hook}`);
    }
    assert.match(listaHbs, /data-test-cargas-filtros [^>]*aria-label="Filtros de cargas"|aria-label="Filtros de cargas"/);
    assert.match(listaHbs, /aria-label="Filtros de cargas"/);
    assert.match(listaHbs, /role="region" aria-label="Lista de cargas" tabindex="0"/);
    assert.match(listaHbs, /<caption class="nexus-cargas-sr">Cargas da organização<\/caption>/);
    for (const coluna of ['Carga', 'Status', 'Veículo', 'Motorista', 'Criada em']) {
        assert.ok(listaHbs.includes(`>${coluna}<`), `coluna ${coluna}`);
    }
    assert.match(listaHbs, /data-test-cargas-indisponivel>\s*<p>Cargas não está disponível neste console\.<\/p>/s);
    assert.match(listaHbs, /<LinkTo @route="console\.pedidos" class="nexus-cargas-btn is-primary" data-test-cargas-ir-pedidos>Ir para Pedidos<\/LinkTo>/);
    assert.match(listaHbs, /Nenhuma carga encontrada com os filtros atuais\./);
    assert.match(listaHbs, /Limpar filtros/);
    assert.match(listaHbs, /Nenhuma carga registrada ainda\./);
    assert.match(listaHbs, /placeholder="Ex\.: 3, 003, #3 ou Carga 3"/);
    assert.match(listaHbs, /maxlength="30"/);
    assert.match(listaHbs, /data-test-cargas-filtrar>Filtrar<\/button>/);
    assert.match(listaHbs, /data-test-cargas-limpar [^>]*>Limpar<\/button>/);
    assert.match(listaHbs, /<tr class="nexus-cargas-linha" data-test-cargas-linha=\{\{carga\.id\}\}>/);
    assert.match(listaHbs, /<LinkTo @route="console\.carga" @model=\{\{carga\.id\}\} class="nexus-cargas-link" data-test-cargas-abrir=\{\{carga\.id\}\}>\{\{carga\.numero\}\}<\/LinkTo>/);
    assert.doesNotMatch(listaHbs, /<tr[^>]*\bonclick\b/i);
    assert.match(listaHbs, /@route="console\.pedidos"/);
    assert.match(listaHbs, /aria-label="Paginação de cargas"/);
    // Aviso de recorte não duplica o texto dentro do resumo "Mostrando N de T".
    const textoRecorteSrc = listaJs.match(/get textoRecorte\(\) \{[\s\S]*?\n    \}/)?.[0] ?? '';
    assert.ok(textoRecorteSrc.length > 0);
    assert.doesNotMatch(textoRecorteSrc, /limite de|refine/i);
    assert.match(listaJs, /AVISO_RECORTE_CARGAS/);
    assert.match(listaJs, /get textoAvisoRecorte\(\) \{\s*return AVISO_RECORTE_CARGAS;/);
    assert.match(listaJs, /Mostrando \$\{this\.cargas\.length\} de \$\{this\.total\} carga\$\{this\.total === 1 \? '' : 's'\}/);

    // Estados e ações obrigatórios.
    for (const trecho of [
        /carregarCargas\(filtros\)/,
        /validarFiltrosCargas\(filtros\)/,
        /this\.estado = 'carregando'/,
        /this\.estado = 'erro'/,
        /this\.estado = 'ok'/,
        /normalizado\.status === 422 \|\| normalizado\.code === 'validacao' \|\| normalizado\.code === 'invalid_request'/,
        /this\.erroFiltro = normalizado\.message;/,
        /this\.limite = res\.limite/,
        /this\.opcoes = res\.opcoes/,
        /get indisponivel\(\) \{\s*return this\.estado === 'erro' && this\.erro\?\.status === 404;/s,
        /focarContainer\('\[data-test-cargas-erro\]'\)/,
        /focarContainer\('\[data-test-cargas-indisponivel\]'\)/,
        /if \(!focarContainer\('\[data-test-cargas-vazio\]'\)\) focarContainer\('\[data-test-cargas-total\]'\)/,
    ]) {
        assert.match(listaJs, trecho);
    }
    assert.equal((listaJs.match(/carregar\(\{ focarResultado: true \}\)/g) ?? []).length, 5);
    assert.match(listaHbs, /role="alert" tabindex="-1" data-test-cargas-erro>/);
    assert.match(listaHbs, /role="status" tabindex="-1" data-test-cargas-vazio>/);
    assert.match(listaHbs, /role="status" tabindex="-1" data-test-cargas-total>/);
    assert.match(listaHbs, /role="note" data-test-cargas-aviso-recorte>/);
    assert.match(listaHbs, /data-test-cargas-tentar [^>]*>Tentar novamente<\/button>/);
});

test('filtro inválido em Cargas preserva a página atual (valida antes de zerar pagina)', () => {
    const filtrar = listaJs.slice(listaJs.indexOf('@action async filtrar(event)'), listaJs.indexOf('@action async limparFiltros(event)'));
    assert.match(filtrar, /const erroLocal = validarFiltrosCargas\(this\.filtrosAtuais\);/);
    assert.ok(filtrar.indexOf('validarFiltrosCargas') < filtrar.indexOf('this.pagina = 1'), 'pagina só zera depois de validar');
});

test('UI do detalhe: hooks, mapa same-origin, paradas numeradas, rota, pedidos e painel P4.1 (C-02..C-06)', () => {
    for (const hook of [
        'data-test-nexus-cargas="detalhe"',
        'data-test-carga-voltar',
        'data-test-carga-carregando',
        'data-test-carga-erro',
        'data-test-carga-tentar',
        'data-test-carga-nao-encontrado',
        'data-test-carga-titulo',
        'data-test-carga-status',
        'data-test-carga-resumo',
        'data-test-carga-mapa',
        'data-test-carga-mapa-img',
        'data-test-carga-mapa-atribuicao',
        'data-test-carga-mapa-degradado',
        'data-test-carga-mapa-fallback',
        'data-test-carga-mapa-tentar',
        'data-test-carga-sem-coordenadas',
        'data-test-carga-rota-resumo',
        'data-test-carga-rota-legenda',
        'data-test-carga-sem-rota',
        'data-test-carga-rota-erro',
        'data-test-carga-rota-tentar',
        'data-test-carga-paradas-erro',
        'data-test-carga-paradas',
        'data-test-carga-parada',
        'data-test-carga-parada-sem-posicao',
        'data-test-carga-pedidos',
        'data-test-carga-pedido-linha',
        'data-test-carga-p41',
    ]) {
        assert.ok(detalheHbs.includes(hook), `hook ausente no detalhe: ${hook}`);
    }
    assert.match(detalheHbs, /<h1 class="nexus-cargas-title" data-test-carga-carregando-titulo>Carregando carga…<\/h1>/);
    assert.match(detalheHbs, /<h1 class="nexus-cargas-title" data-test-carga-erro-titulo>Não foi possível carregar a carga\.<\/h1>/);
    assert.match(detalheHbs, /<h1 class="nexus-cargas-title" data-test-carga-nao-encontrado-titulo>Carga não encontrada<\/h1>/);
    assert.match(detalheHbs, /A carga não existe ou não pertence à organização desta sessão\./);
    assert.match(detalheHbs, /data-test-carga-voltar><span aria-hidden="true">←<\/span> Voltar para cargas<\/LinkTo>/);
    assert.match(detalheHbs, /Mapa em modo alternativo/);
    assert.match(detalheHbs, /Mapa indisponível no navegador — use a lista de paradas abaixo\./);
    assert.match(detalheHbs, /Sem coordenadas para exibir no mapa\./);
    assert.match(detalheHbs, /As paradas continuam na lista abaixo\./);
    assert.match(detalheHbs, /Fonte alternativa em uso/);
    assert.match(detalheHbs, /Sem posição recebida · Fora do mapa/);
    assert.match(detalheHbs, /Confirmado por quem entregou/);
    assert.match(detalheHbs, /Ainda não confirmada por quem entregou\./);
    assert.match(detalheHbs, /Nenhuma parada com endereço nesta carga\./);
    assert.match(detalheHbs, /Nenhum pedido vinculado a esta carga\./);
    assert.match(detalheJs, /`Rota salva · versão \$\{this\.rotaVersao\} · \$\{this\.rotaDistancia\} · \$\{this\.rotaDuracao\}`/);
    assert.match(detalheHbs, /\{\{this\.rotaLegenda\}\}/);
    assert.match(detalheHbs, /data-test-carga-sem-rota>Sem rota salva<\/p>/);

    // Imagem do mapa: src same-origin via urlMapa, alt descritivo, sem loading=lazy, sem JS de mapa.
    assert.match(
        detalheHbs,
        /<img\s+class="nexus-cargas-mapa-img"\s+src=\{\{this\.urlMapa\}\}\s+alt=\{\{this\.altMapa\}\}\s+decoding="async"\s+data-test-carga-mapa-img\s+\{\{on "error" this\.mapaFalhou\}\}\s*\/>/s
    );
    const mapaImgTag = detalheHbs.slice(detalheHbs.indexOf('class="nexus-cargas-mapa-img"'), detalheHbs.indexOf('/>', detalheHbs.indexOf('class="nexus-cargas-mapa-img"')));
    assert.doesNotMatch(mapaImgTag, /loading=/, 'mapa é conteúdo principal acima da dobra: sem lazy');
    assert.doesNotMatch(detalheHbs, /Leaflet|mapbox|mapLibre|new google\.maps|google\.maps\./i);
    assert.doesNotMatch(detalheHbs, /<iframe/i);

    // Paradas: lista ordenada com número visível (mesmo número do pino), endereço e pills.
    assert.match(detalheHbs, /<ol class="nexus-cargas-paradas" data-test-carga-paradas>/);
    assert.match(detalheHbs, /<li class="nexus-cargas-parada" data-test-carga-parada=\{\{parada\.destinationId\}\} data-parada-numero=\{\{parada\.numero\}\}>/);
    assert.match(detalheHbs, /<span class="nexus-cargas-marcador \{\{if parada\.semPosicao "is-sem-posicao"\}\}">\{\{parada\.numero\}\}<\/span>/);
    assert.match(detalheHbs, /<p class="nexus-cargas-parada-endereco">\{\{parada\.endereco\}\}<\/p>/);

    // Pedidos da carga: status na carga (não status comercial), total formatado, link só com UUID.
    assert.match(detalheHbs, /<th scope="col">Status na carga<\/th>/);
    assert.match(detalheHbs, /\{\{#if item\.orderUuid\}\}\s*<LinkTo @route="console\.pedido" @model=\{\{item\.orderUuid\}\} class="nexus-cargas-link">\{\{item\.numero\}\}<\/LinkTo>/s);
    assert.match(detalheHbs, /\{\{else\}\}\s*\{\{item\.numero\}\}\s*\{\{\/if\}\}/s);
    assert.match(detalheHbs, /class="nexus-cargas-num">\{\{item\.totalFormatado\}\}<\/td>/);

    // P4.1: painel único na mesma tela, abaixo do resumo/pedidos, reusando o componente portado.
    const ocorrenciasP41 = detalheHbs.match(/<NexusP41::Panel @context="manifest"/g) ?? [];
    assert.equal(ocorrenciasP41.length, 1);
    assert.match(detalheHbs, /<NexusP41::Panel @context="manifest" @manifest=\{\{this\.detalhe\.carga\}\} @manifestId=\{\{this\.id\}\} \/>/);
    assert.match(detalheHbs, /<h2 id="nexus-carga-p41-titulo" class="nexus-cargas-card-titulo">Complementos da Expedição<\/h2>/);
    assert.ok(existsSync(p41PanelJsPath) && existsSync(p41PanelHbsPath) && existsSync(p41HelperPath), 'painel P4.1 portado para app/');
    assert.ok(detalheHbs.indexOf('data-test-carga-p41') > detalheHbs.indexOf('data-test-carga-mapa'), 'P4.1 depois do mapa/resumo');
    assert.equal((detalheHbs.match(/<h1\b/g) ?? []).length, 4, 'um h1 por estado (carregando, erro, 404, ok)');
    assert.equal((listaHbs.match(/<h1\b/g) ?? []).length, 1, 'lista tem exatamente um h1');

    // Código do detalhe: carrega os 3 blocos, ignora resposta após destroy, fallback do mapa em error.
    for (const trecho of [
        /carregarCarga\(this\.id\)/,
        /carregarBlocosDoDetalhe\(this\.id\)/,
        /carregarBlocoEnderecosCarga\(this\.id\)/,
        /carregarBlocoRotaCarga\(this\.id\)/,
        /this\.blocoEnderecos = enderecos/,
        /this\.blocoRota = rota/,
        /this\.estado = 'carregando'/,
        /this\.estado = 'erro'/,
        /this\.estado = 'ok'/,
        /this\.mapaImgFalhou = true/,
        /avaliarBlocosCarga\(this\.blocoRota, this\.blocoEnderecos, this\.mapaImgFalhou\)/,
        /formatarDistancia\(this\.detalhe\?\.rota\?\.distancia_m/,
        /formatarDuracao\(this\.detalhe\?\.rota\?\.duracao_s/,
        /if \(this\.isDestroyed \|\| this\.isDestroying\) return;/,
        /rotuloNaCarga\(item\?\.status\)/,
        /uuidValido\(item\?\.order_id\)/,
        /uuidValido\(confirmadaPor\)/,
    ]) {
        assert.match(detalheJs, trecho);
    }
    // B1/C-05: /rota e /enderecos não podem dividir um único estado/Promise.all que descarta o bloco saudável.
    assert.doesNotMatch(detalheJs, /Promise\.all\(\[carregarRotaCarga\(this\.id\), carregarEnderecosCarga\(this\.id\)\]\)/);
    assert.doesNotMatch(detalheJs, /blocoEstado|blocoErro/);
    assert.doesNotMatch(detalheHbs, /blocoEstado|blocoErro/);
    // Template: mapa/paradas presos só a enderecosEstado; legenda/erro de rota presos só a rotaEstado.
    assert.match(detalheHbs, /\{\{#if \(eq this\.enderecosEstado "carregando"\)\}\}/);
    assert.match(detalheHbs, /\{\{else if \(eq this\.enderecosEstado "erro"\)\}\}/);
    assert.match(detalheHbs, /\{\{#if \(eq this\.rotaEstado "ok"\)\}\}/);
    assert.match(detalheHbs, /\{\{#if \(eq this\.rotaEstado "erro"\)\}\}/);
    assert.match(detalheHbs, /data-test-carga-rota-erro>\s*<span>Rota indisponível agora\./s);
    assert.match(detalheHbs, /data-test-carga-rota-tentar \{\{on "click" this\.tentarNovamenteRota\}\}>Tentar novamente<\/button>/);
    // Parada sem coordenada nunca some da lista nem é renumerada: numero = índice do envelope (1..N).
    assert.match(detalheJs, /numero: item\.numero \?\? indice \+ 1/);
    assert.match(detalheJs, /semPosicao: !\(/);
});

test('C-05 bloco do detalhe: /rota e /enderecos independentes (rota 500 mantém mapa/paradas; enderecos 500 mantém rota)', async () => {
    const respostaEnderecos = {
        data: {
            total: 3,
            itens: [
                {
                    destination_id: 'd1',
                    endereco: {
                        endereco: 'Rua Um, 10',
                        latitude: -3.1,
                        longitude: -60,
                        precisao: 'porta',
                        fonte: 'google',
                        mapa: { atribuicao: '© OpenStreetMap', degradado: false },
                    },
                },
                {
                    destination_id: 'd2',
                    endereco: {
                        endereco: 'Rua Dois, 20',
                        latitude: null,
                        longitude: null,
                        precisao: 'pino_cidade',
                        fonte: 'cnefe',
                        mapa: { atribuicao: '© OpenStreetMap', degradado: false },
                    },
                },
                {
                    destination_id: 'd3',
                    endereco: {
                        endereco: 'Rua Três, 30',
                        latitude: -3.2,
                        longitude: -60.1,
                        precisao: 'rua',
                        fonte: 'openstreetmap',
                        mapa: { atribuicao: '© OpenStreetMap', degradado: false },
                    },
                },
            ],
        },
    };
    const respostaRota = {
        data: {
            carga: {
                rota_versao: 2,
                distancia_m: 1500,
                duracao_s: 600,
                rota_geojson: {
                    geometria: [
                        [-60, -3.1],
                        [-60.1, -3.2],
                    ],
                },
            },
            paradas: [{ destination_id: 'd1', cliente: 'Cliente Um', pedidos: [{ numero: 10 }], total_cents: 1290 }],
        },
    };

    // (a) /rota 500 + /enderecos 200: imagem do mapa e lista de paradas continuam; rota fica indisponível com retry próprio.
    let stub = stubFetch((call) => {
        if (call.url.endsWith(`/cargas/${CARGA_ID}/rota`)) {
            return Promise.resolve(respostaJson({ error: { codigo: 'internal_error', message: 'Falha ao carregar a rota.' } }, 500));
        }
        if (call.url.endsWith(`/cargas/${CARGA_ID}/enderecos`)) return Promise.resolve(respostaJson(respostaEnderecos, 200));
        return Promise.resolve(respostaJson({ error: { codigo: 'not_found', message: 'x' } }, 404));
    });
    try {
        const blocos = await h.carregarBlocosDoDetalhe(CARGA_ID);
        assert.equal(stub.calls.length, 2);
        assert.equal(blocos.rota.estado, 'erro');
        assert.equal(blocos.rota.erro.status, 500);
        assert.equal(blocos.rota.erro.message, 'Falha ao carregar a rota.');
        assert.equal(blocos.rota.dado, null);
        assert.equal(blocos.enderecos.estado, 'ok');
        assert.equal(blocos.enderecos.erro, null);
        assert.equal(blocos.enderecos.dado.total, 3);
        assert.equal(blocos.enderecos.dado.itens.length, 3);

        const visao = h.avaliarBlocosCarga(blocos.rota, blocos.enderecos, false);
        assert.equal(visao.mostrarFallbackMapa, false, 'falha de /rota não troca o mapa pelo fallback');
        assert.equal(visao.mostrarImagemMapa, true, 'imagem same-origin do mapa continua');
        assert.equal(visao.enderecosIndisponiveis, false);
        assert.equal(visao.mostrarListaParadas, true, 'lista de paradas continua');
        assert.equal(visao.totalParadas, 3);
        assert.equal(visao.semCoordenadas, false);
        assert.equal(visao.rotaIndisponivel, true);
        assert.equal(visao.rotaOk, false);
        assert.equal(visao.mostrarLegendaRota, false);
        assert.equal(visao.mostrarSemRota, false, 'erro de rota não vira "Sem rota salva"');
        assert.equal(visao.rotaErroMensagem, 'Falha ao carregar a rota.');
        assert.equal(visao.enderecosErroMensagem, '');
    } finally {
        stub.restore();
    }

    // (b) /enderecos 500 + /rota 200: fallback do mapa e paradas indisponíveis, mas a rota continua legível/desenhável.
    stub = stubFetch((call) => {
        if (call.url.endsWith(`/cargas/${CARGA_ID}/rota`)) return Promise.resolve(respostaJson(respostaRota, 200));
        if (call.url.endsWith(`/cargas/${CARGA_ID}/enderecos`)) {
            return Promise.resolve(respostaJson({ error: { codigo: 'internal_error', message: 'Falha ao carregar endereços.' } }, 500));
        }
        return Promise.resolve(respostaJson({}, 404));
    });
    try {
        const blocos = await h.carregarBlocosDoDetalhe(CARGA_ID);
        assert.equal(blocos.rota.estado, 'ok');
        assert.equal(blocos.rota.dado.paradas.length, 1);
        assert.equal(blocos.enderecos.estado, 'erro');
        assert.equal(blocos.enderecos.erro.status, 500);
        assert.equal(blocos.enderecos.dado, null);
        const visao = h.avaliarBlocosCarga(blocos.rota, blocos.enderecos, false);
        assert.equal(visao.mostrarFallbackMapa, true, 'falha de /enderecos usa o fallback do mapa');
        assert.equal(visao.mostrarImagemMapa, false);
        assert.equal(visao.enderecosIndisponiveis, true);
        assert.equal(visao.mostrarListaParadas, false);
        assert.equal(visao.totalParadas, null);
        assert.equal(visao.rotaOk, true);
        assert.equal(visao.rotaIndisponivel, false, 'falha de /enderecos não marca rota indisponível');
        assert.equal(visao.temGeometria, true);
        assert.equal(visao.mostrarLegendaRota, true, 'legenda da rota salva continua');
    } finally {
        stub.restore();
    }

    // (c) retries independentes: retry de rota não refaz /enderecos; retry de endereços não refaz /rota.
    let chamadas = [];
    const soRota = await h.carregarBlocoRotaCarga(CARGA_ID, {
        carregarRota: async (id) => {
            chamadas.push(`rota:${id}`);
            return respostaRota;
        },
    });
    assert.equal(soRota.estado, 'ok');
    assert.deepEqual(chamadas, [`rota:${CARGA_ID}`]);
    chamadas = [];
    const soEnderecos = await h.carregarBlocoEnderecosCarga(CARGA_ID, {
        carregarEnderecos: async (id) => {
            chamadas.push(`enderecos:${id}`);
            return respostaEnderecos;
        },
    });
    assert.equal(soEnderecos.estado, 'ok');
    assert.deepEqual(chamadas, [`enderecos:${CARGA_ID}`]);
    const erroSemRota = await h.carregarBlocoRotaCarga(CARGA_ID, {
        carregarRota: async () => {
            throw new Error('timeout');
        },
    });
    assert.equal(erroSemRota.estado, 'erro');
    assert.equal(erroSemRota.dado, null);
    assert.equal(erroSemRota.erro.message, 'timeout');

    // (d) ambos ok sem coordenadas e sem geometria → "Sem coordenadas" (sem imagem e sem fallback).
    const blocosSemNada = await h.carregarBlocosDoDetalhe(CARGA_ID, {
        carregarRota: async () => ({ carga: {}, paradas: [] }),
        carregarEnderecos: async () => ({
            total: 1,
            itens: [{ destination_id: 'x', numero: 1, endereco: { latitude: null, longitude: null } }],
        }),
    });
    const visaoSemNada = h.avaliarBlocosCarga(blocosSemNada.rota, blocosSemNada.enderecos, false);
    assert.equal(visaoSemNada.semCoordenadas, true);
    assert.equal(visaoSemNada.mostrarImagemMapa, false);
    assert.equal(visaoSemNada.mostrarFallbackMapa, false);
    assert.equal(visaoSemNada.mostrarSemRota, true);
    assert.equal(visaoSemNada.mostrarListaParadas, true);
});

test('menu Cargas: registra item de header em console.cargas (ícone truck, prioridade 2) sem duplicar', () => {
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
    menu._resetMenuCargasParaTeste();
    assert.equal(menu.sincronizarMenuCargas(owner), true);
    assert.equal(menu.sincronizarMenuCargas(owner), true);
    assert.equal(registrados.length, 1);
    assert.equal(registrados[0].titulo, 'Cargas');
    assert.equal(registrados[0].route, 'console.cargas');
    assert.equal(registrados[0].opcoes.icon, 'truck');
    assert.equal(registrados[0].opcoes.priority, 2);
    assert.equal(menu.MENU_CARGAS.slug, 'cargas');
    assert.equal(menu.sincronizarMenuCargas(null), false);
    // Já existente no registry: não registra de novo.
    menu._resetMenuCargasParaTeste();
    const jaExiste = {
        lookup(name) {
            if (name === 'service:universe/registry-service') {
                return { getRegistry: () => [{ id: 'cargas', slug: 'cargas' }] };
            }
            if (name === 'service:universe/menu-service') return menuService;
            return null;
        },
    };
    assert.equal(menu.sincronizarMenuCargas(jaExiste), true);
    assert.equal(registrados.length, 1);
    // Ordem do menu (Design C-07): Pedidos 1, Cargas 2, Equipe 3.
    const equipeMenu = read('app', 'utils', 'nexus-equipe-menu.js');
    assert.match(equipeMenu, /prioridade: 3,/);
    const pedidosMenu = read('app', 'utils', 'nexus-pedidos-menu.js');
    assert.match(pedidosMenu, /prioridade: 1,/);
    // O serviço de flags sincroniza Cargas junto com Pedidos/Equipe.
    assert.match(flagsService, /import \{ sincronizarMenuCargas \} from '\.\.\/utils\/nexus-cargas-menu';/);
    assert.match(flagsService, /sincronizarMenuCargas\(getOwner\(this\)\)/);
});

test('rotas, templates e arquivos das telas Cargas existem e ficam antes do catch-all', () => {
    for (const fonte of [routerJs, routerMapJs]) {
        assert.match(fonte, /this\.route\('cargas'\);/);
        assert.match(fonte, /this\.route\('carga', \{ path: 'cargas\/:id' \}\);/);
        const idxCargas = fonte.indexOf("this.route('cargas')");
        const idxVirtualConsole = fonte.indexOf("\n        this.route('virtual', { path: '/:slug' });");
        assert.ok(idxVirtualConsole > 0);
        assert.ok(idxCargas < idxVirtualConsole);
    }
    assert.match(routeLista, /class ConsoleCargasRoute/);
    assert.match(routeDetalhe, /class ConsoleCargaRoute/);
    assert.match(routeDetalhe, /model\(params\)/);
    assert.match(templateLista, /<NexusCargas::Lista \/>/);
    assert.match(templateDetalhe, /<NexusCargas::Detalhe @id=\{\{@model\}\} \/>/);
    assert.match(templateLista, /<Layout::Section::Body class="nexus-cargas-body" tabindex="0" \{\{window-claim\}\}>/);
    assert.match(templateDetalhe, /<Layout::Section::Body class="nexus-cargas-body" tabindex="0" \{\{window-claim\}\}>/);
    assert.match(appCss, /@import 'nexus-cargas\.css';/);
    assert.ok(existsSync(listaJsPath) && existsSync(listaHbsPath) && existsSync(detalheJsPath) && existsSync(detalheHbsPath));
});

test('CSS: só tokens --fb-*, zero hex, amostra da rota na cor do BFF, responsividade e alvos', () => {
    assert.match(css, /var\(--fb-text\)/);
    assert.match(css, /var\(--fb-border\)/);
    assert.match(css, /var\(--fb-focus\)/);
    assert.match(css, /var\(--fb-critical\)/);
    assert.match(css, /var\(--fb-primary\)/);
    // C-10: nenhum hex no CSS; a amostra da polyline usa a mesma cor em rgb().
    assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/);
    assert.match(css, /\.nexus-cargas-rota-amostra\s*\{[^}]*border-top:\s*3px solid rgb\(29 78 216\);/s);
    assert.match(css, /\.nexus-cargas-mapa-img\s*\{[^}]*aspect-ratio:\s*16 \/ 9;[^}]*object-fit:\s*contain;/s);
    assert.match(css, /\.nexus-cargas-body\s*\{[^}]*overflow-y:\s*auto;[^}]*\}/s);
    assert.match(css, /\.nexus-cargas-body:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--fb-focus\);[^}]*\}/s);
    assert.match(css, /\.nexus-cargas-tabela-wrap\s*\{[^}]*overflow-x:\s*auto;[^}]*\}/s);
    assert.match(css, /\.nexus-cargas-linha \.nexus-cargas-link::after\s*\{[^}]*position:\s*absolute;[^}]*inset:\s*0;[^}]*\}/s);
    assert.match(css, /\.nexus-cargas-parada-endereco\s*\{[^}]*overflow-wrap:\s*anywhere;[^}]*\}/s);
    assert.match(css, /\.nexus-cargas-marcador\.is-sem-posicao\s*\{[^}]*border:\s*1px dashed var\(--fb-muted\);[^}]*\}/s);
    assert.match(css, /\.nexus-cargas-pill\.is-ok\s*\{[^}]*var\(--fb-ok\)/s);
    assert.match(css, /\.nexus-cargas-pill\.is-warn\s*\{[^}]*var\(--fb-warn\)/s);
    assert.match(css, /\.nexus-cargas-pill\.is-critical\s*\{[^}]*var\(--fb-critical\)/s);
    assert.match(css, /\.nexus-cargas-pill\.is-info\s*\{[^}]*var\(--fb-info\)/s);
    const mobile = css.match(/@media \(width <= 1023px\)\s*\{([\s\S]*?)\n\}/);
    assert.ok(mobile, 'deve existir breakpoint de 1023px');
    assert.match(mobile[1], /\.nexus-cargas-input[\s\S]*?min-height:\s*44px;/);
    assert.match(mobile[1], /\.nexus-cargas-link[\s\S]*?min-width:\s*44px;/);
    assert.match(css, /@media \(width <= 767px\)/);
    const mobile767 = css.match(/@media \(width <= 767px\)\s*\{([\s\S]*?)\n\}/);
    assert.ok(mobile767, 'deve existir breakpoint de 767px');
    // C-09 Rev. 3: tabela com min-width >=600px em <768 e pílula/placa em 1 linha.
    assert.match(mobile767[1], /\.nexus-cargas-tabela\s*\{[^}]*min-width:\s*640px;/s);
    assert.match(mobile767[1], /\.nexus-cargas-tabela \.nexus-cargas-pill[\s\S]*?white-space:\s*nowrap;[^}]*overflow-wrap:\s*normal;/s);
    assert.match(mobile767[1], /\.nexus-cargas-veiculo-placa\s*\{[^}]*white-space:\s*nowrap;[^}]*overflow-wrap:\s*normal;/s);
    assert.match(css, /@media \(width <= 640px\)/);
    assert.doesNotMatch(css, /expedicao\.billhigiene\.tech/i);
});

test('segurança dos templates: sem HTML cru, iframe, javascript: ou estilo inline com dado de API', () => {
    for (const [nome, fonte] of [
        ['lista.hbs', listaHbs],
        ['detalhe.hbs', detalheHbs],
        ['cargas.hbs', templateLista],
        ['carga.hbs', templateDetalhe],
    ]) {
        assert.doesNotMatch(fonte, /\{\{\{/, `${nome} não pode usar triplo mustache (XSS)`);
        assert.doesNotMatch(fonte, /<iframe/i, `${nome} não pode embutir iframe`);
        assert.doesNotMatch(fonte, /javascript:/i, `${nome} não pode ter URL javascript:`);
        assert.doesNotMatch(fonte, /\bstyle=/, `${nome} não deve usar style inline`);
    }
    assert.doesNotMatch(listaJs + detalheJs + utilSrc, /localStorage|sessionStorage|document\.cookie/);
    // Escape Handlebars: os campos de API entram só via {{ }} (nunca {{{ }}}).
    assert.match(listaHbs, /\{\{carga\.numero\}\}/);
    assert.match(detalheHbs, /\{\{parada\.endereco\}\}/);
    assert.match(detalheHbs, /\{\{this\.cargaView\.numero\}\}/);
});

test('CI roda o teste node das telas Cargas', () => {
    assert.match(ciYml, /tests\/node\/cargas-console-ui\.test\.mjs/);
});
