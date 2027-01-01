/* Modificado/adicionado pela Expedição Nexus em 2027-01-01 (P4.2-08 UI — Operação ao vivo / rastreio). */
// Testes de regressão da P4.2-08 no console: helper puro (contrato p4208-v1,
// D-9 fechado com Design), dicionário PT-BR, formato, normalizadores, erros,
// same-origin/CSRF/Idempotency-Key, portal/diálogos e textos proibidos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const consoleRoot = join(here, '..', '..');
const helperPath = join(consoleRoot, 'app', 'utils', 'nexus-p42-08.js');
const componentJsPath = join(consoleRoot, 'app', 'components', 'nexus-p4208', 'operacao-ao-vivo.js');
const componentHbsPath = join(consoleRoot, 'app', 'components', 'nexus-p4208', 'operacao-ao-vivo.hbs');
const mapJsPath = join(consoleRoot, 'app', 'components', 'nexus-p4208', 'mapa-ao-vivo.js');
const mapHbsPath = join(consoleRoot, 'app', 'components', 'nexus-p4208', 'mapa-ao-vivo.hbs');
const cssPath = join(consoleRoot, 'app', 'styles', 'nexus-p4-2-08.css');
const servicePath = join(consoleRoot, 'app', 'services', 'nexus-p4209-flags.js');
const scopePath = join(consoleRoot, 'app', 'instance-initializers', 'register-settings-scopes.js');
const routerPath = join(consoleRoot, 'app', 'router.js');
const routerMapPath = join(consoleRoot, 'router.map.js');
const templatePath = join(consoleRoot, 'app', 'templates', 'console', 'settings', 'operacao-ao-vivo.hbs');
const routePath = join(consoleRoot, 'app', 'routes', 'console', 'settings', 'operacao-ao-vivo.js');

const helperSource = readFileSync(helperPath, 'utf8');
const componentJs = readFileSync(componentJsPath, 'utf8');
const componentHbs = readFileSync(componentHbsPath, 'utf8');
const mapJs = readFileSync(mapJsPath, 'utf8');
const mapHbs = readFileSync(mapHbsPath, 'utf8');
const css = readFileSync(cssPath, 'utf8');
const serviceJs = readFileSync(servicePath, 'utf8');
const scopeJs = readFileSync(scopePath, 'utf8');
const routerJs = readFileSync(routerPath, 'utf8');
const routerMapJs = readFileSync(routerMapPath, 'utf8');
const templateHbs = readFileSync(templatePath, 'utf8');
const routeJs = readFileSync(routePath, 'utf8');
const helper = await import(`data:text/javascript;base64,${Buffer.from(helperSource, 'utf8').toString('base64')}`);

function stubFetch(handler) {
    const original = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url, opts = {}) => {
        calls.push({ url, method: opts.method || 'GET', headers: opts.headers || {}, body: opts.body ?? null, credentials: opts.credentials, cache: opts.cache });
        return handler(url, opts, calls);
    };
    return {
        calls,
        restore: () => {
            globalThis.fetch = original;
        },
    };
}

function respostaJson(corpo, status = 200, headers = {}) {
    return {
        ok: status >= 200 && status < 300,
        status,
        headers: { get: (nome) => headers[nome] ?? headers[nome.toLowerCase()] ?? null },
        async json() {
            if (status === 204) throw new Error('sem corpo');
            return corpo;
        },
    };
}

test('base do BFF é única, same-origin, e o helper não usa browser storage/log', () => {
    assert.equal(helper.P4208_BFF_BASE, '/api/v1/expedicao/rastreio');
    assert.equal(helperSource.match(/export const P4208_BFF_BASE = /g)?.length, 1);
    assert.equal(helper.caminhoSeguro('/api/v1/expedicao/rastreio/live'), '/api/v1/expedicao/rastreio/live');
    for (const ruim of ['//evil.example/x', 'https://evil.example/x', '/\\evil.example', '/ok\n', '/ok\\x', '', null, undefined]) {
        assert.equal(helper.caminhoSeguro(ruim), null, `deveria recusar ${JSON.stringify(ruim)}`);
    }
    for (const fonte of [helperSource, componentJs, mapJs, serviceJs]) {
        assert.doesNotMatch(fonte, /localStorage|sessionStorage|indexedDB|console\.(log|info|debug|warn|error)\(/, 'nao pode persistir/logar estado de rastreio');
    }
    assert.doesNotMatch(helperSource, /googleapis|AIza[0-9A-Za-z_-]{6,}/);
});

test('D-9 — status público: cada slug vira o rótulo aprovado e desconhecido não renderiza', () => {
    assert.deepEqual(helper.STATUS_PUBLICO, {
        preparando: 'Em preparação',
        em_rota: 'Em rota',
        entregue: 'Entregue',
        cancelado: 'Cancelado',
    });
    assert.equal(helper.rotuloStatusPublico('preparando'), 'Em preparação');
    assert.equal(helper.rotuloStatusPublico('em_rota'), 'Em rota');
    assert.equal(helper.rotuloStatusPublico('entregue'), 'Entregue');
    assert.equal(helper.rotuloStatusPublico('cancelado'), 'Cancelado');
    assert.equal(helper.rotuloStatusPublico('em_rota', 'Em rota'), 'Em rota');
    assert.equal(helper.rotuloStatusPublico('em_rota', 'texto arbitrario'), 'Em rota');
    assert.equal(helper.rotuloStatusPublico('em_rota', 'Entregue'), 'Em rota');
    assert.equal(helper.rotuloStatusPublico('dispatched'), null);
    assert.equal(helper.rotuloStatusPublico(''), null);
    assert.equal(helper.rotuloStatusPublico(null), null);
    assert.deepEqual(Object.values(helper.STATUS_PEDIDO).includes('Dispatched'), false);
    assert.equal(helper.rotuloStatusPedido('dispatched'), 'Despachado');
    assert.equal(helper.rotuloStatusPedido('started'), 'Iniciado');
    assert.equal(helper.rotuloStatusPedido('created'), 'Criado');
    assert.equal(helper.rotuloStatusPedido('ready'), 'Pronto');
    assert.equal(helper.rotuloStatusPedido('completed'), 'Concluído');
    assert.equal(helper.rotuloStatusPedido('canceled'), 'Cancelado');
    assert.equal(helper.rotuloStatusPedido('cancelled'), 'Cancelado');
    assert.equal(helper.rotuloStatusPedido('failed'), 'Falhou');
    assert.equal(helper.rotuloStatusPedido('attempt_failed'), 'Tentativa de entrega falhou');
    assert.equal(helper.rotuloStatusPedido('returning'), 'Retornando ao depósito');
    assert.equal(helper.rotuloStatusPedido('returned'), 'Devolvido ao depósito');
    assert.equal(helper.rotuloStatusPedido('sem_status'), 'Sem status');
    assert.equal(helper.rotuloStatusPedido('qualquer_coisa'), 'Outro');
});

test('D-9 — eventos, instruções e comprovantes: literais aprovados, fallback e omissão sem slug', () => {
    assert.deepEqual(helper.EVENTOS_PUBLICOS_APROVADOS, ['Pedido criado', 'Saiu para entrega', 'Tentativa de entrega registrada', 'Entrega concluída', 'Pedido cancelado']);
    assert.deepEqual(
        helper.eventosPublicos([
            { descricao: 'Pedido criado', criado_em: '2026-12-31T12:00:00-03:00' },
            { descricao: '', criado_em: '2026-12-31T12:01:00-03:00' },
            null,
            { descricao: 'Texto legado desconhecido', criado_em: null },
        ]),
        [
            { descricao: 'Pedido criado', criado_em: '2026-12-31T12:00:00-03:00' },
            { descricao: 'Texto legado desconhecido', criado_em: null },
        ]
    );
    assert.equal(helper.eventosPublicos(Array.from({ length: 60 }, (_, i) => ({ descricao: `E${i}`, criado_em: null }))).length, 50);

    assert.deepEqual(helper.INSTRUCOES_PUBLICAS, {
        entrega_em_rota: 'Seu pedido está em rota de entrega.',
        preparando: 'Seu pedido está em preparação.',
        entrega_concluida: 'Seu pedido foi entregue.',
        pedido_cancelado: 'Seu pedido foi cancelado.',
    });
    assert.deepEqual(
        helper.instrucoesPublicas([
            { codigo: 'entrega_em_rota', texto: 'qualquer' },
            { codigo: 'preparando' },
            { codigo: 'entrega_concluida' },
            { codigo: 'pedido_cancelado' },
            { codigo: 'codigo_desconhecido', texto: 'Texto público legado.' },
            { codigo: 'codigo_sem_texto' },
            null,
        ]),
        [
            { texto: 'Seu pedido está em rota de entrega.' },
            { texto: 'Seu pedido está em preparação.' },
            { texto: 'Seu pedido foi entregue.' },
            { texto: 'Seu pedido foi cancelado.' },
            { texto: 'Texto público legado.' },
        ]
    );

    assert.deepEqual(helper.PROVAS_PUBLICAS, { foto_entrega: 'Foto da entrega', assinatura: 'Assinatura da entrega' });
    const provas = helper.provasPublicas([
        { tipo: 'foto_entrega', url_assinada: 'https://cdn.invalid/a', criado_em: '2026-12-31T12:00:00Z', expira_em: '2026-12-31T12:05:00Z' },
        { tipo: 'assinatura', url_assinada: '' },
        { tipo: 'desconhecido', url_assinada: 'https://cdn.invalid/x' },
    ]);
    assert.equal(provas.length, 1);
    assert.equal(provas[0].rotulo, 'Foto da entrega');
    assert.equal(provas[0].url_assinada, 'https://cdn.invalid/a');
});

test('formatação PT-BR: data/hora com fuso neutro, idade, coordenadas, rumo e velocidade', () => {
    const dh = helper.formatarDataHoraP4208('2026-12-31T19:10:00-03:00');
    assert.equal(dh, '31/12/2026 19:10 (UTC−03:00)');
    assert.doesNotMatch(dh, /Brasília/);
    assert.equal(helper.formatarHoraP4208('2026-12-31T19:10:00-03:00'), '19:10 (UTC−03:00)');
    assert.equal(helper.formatarDataHoraP4208('2026-12-31T12:00:00Z'), '31/12/2026 12:00 (UTC)');
    assert.equal(helper.formatarDataHoraP4208(null), '—');
    assert.equal(helper.idadeHumana(12), 'há 12 s');
    assert.equal(helper.idadeHumana(125), 'há 2 min');
    assert.equal(helper.idadeHumana(3720), 'há 1 h 2 min');
    assert.equal(helper.idadeHumana(null), '—');
    assert.equal(helper.formatarCoordenada(-23.55), '-23,55000');
    assert.equal(helper.formatarCoordenada(-46.63), '-46,63000');
    assert.equal(helper.formatarGraus(135), '135');
    assert.equal(helper.formatarGraus(135.5), '135,5');
    assert.equal(helper.formatarGraus(null), null);
    assert.equal(helper.formatarVelocidade(42), '42');
    assert.equal(helper.formatarVelocidade(42.5), '42,5');
    assert.equal(helper.formatarVelocidade(undefined), null);
    assert.equal(helper.formatarInteiro(1200), '1.200');
});

test('normalizadores fiéis ao envelope p4208-v1 (live, posições, links, criação, auditoria)', () => {
    const live = helper.normalizarListaAoVivo({
        data: [
            {
                pedido: { numero: 'PED-0001', status: 'dispatched', atualizado_em: '2026-12-31T12:00:00-03:00' },
                motorista: { uuid: 'drv-1', nome: 'Motorista Exemplo' },
                posicao: { latitude: -23.55, longitude: -46.63, direcao_graus: 135, velocidade_kmh: 42, capturada_em: '2026-12-31T12:00:05-03:00', idade_s: 12, desatualizada: false },
                sem_posicao: false,
            },
            { pedido: { numero: 'PED-0002', status: 'started', atualizado_em: null }, motorista: { uuid: 'drv-2', nome: '' }, posicao: null, sem_posicao: true },
        ],
        meta: { proximo_cursor: 'cur-1', gerado_em: '2026-12-31T12:00:17-03:00', janela_s: 900, limite: 50 },
    });
    assert.equal(live.itens.length, 2);
    assert.equal(live.itens[0].posicao.latitude, -23.55);
    assert.equal(live.itens[0].posicao.idade_s, 12);
    assert.equal(live.itens[0].sem_posicao, false);
    assert.equal(live.itens[1].posicao, null);
    assert.equal(live.itens[1].sem_posicao, true);
    assert.equal(live.itens[1].motorista.nome, 'Motorista');
    assert.equal(live.meta.proximo_cursor, 'cur-1');
    assert.equal(live.meta.janela_s, 900);

    const pos = helper.normalizarPosicoes({
        data: {
            pedido: { numero: 'PED-0001', status: 'dispatched' },
            posicoes: [
                { latitude: -23.1, longitude: -46.2, direcao_graus: 90, velocidade_kmh: 30, capturada_em: '2026-12-31T12:00:00-03:00' },
                { latitude: 'x', longitude: -46 },
                { latitude: -23.3, longitude: -46.4, direcao_graus: null, velocidade_kmh: null, capturada_em: null },
            ],
        },
        meta: { proximo_cursor: 'p2', limite: 200 },
    });
    assert.equal(pos.posicoes.length, 2);
    assert.equal(pos.posicoes[0].direcao_graus, 90);
    assert.equal(pos.posicoes[1].direcao_graus, null);
    assert.equal(pos.meta.proximo_cursor, 'p2');

    const links = helper.normalizarLinks({
        data: [
            {
                id: 'l1',
                numero: 'PED-0001',
                status: 'ativo',
                exigir_pin: true,
                expor_provas: false,
                expira_em: '2027-01-01T12:00:00-03:00',
                criado_em: '2026-12-31T12:00:00-03:00',
                revogado_em: null,
                consultas: 3,
                ultima_consulta_em: '2026-12-31T12:10:00-03:00',
            },
            { id: 'l2', numero: 'PED-0002', status: 'expirado', consultas: 0 },
            { id: 'l3', numero: 'PED-0003', status: 'suspenso' },
        ],
        meta: { proximo_cursor: null, gerado_em: '2026-12-31T12:00:00-03:00' },
    });
    assert.equal(links.itens[0].consultas, 3);
    assert.equal(links.itens[1].consultas, 0);
    assert.equal(links.itens[2].status, '');

    const criado = helper.normalizarLinkCriado({
        data: {
            id: 'l9',
            numero: 'PED-0001',
            url: 'https://exemplo.invalid/public/tracking/PED-0001?token=abc',
            token: 'abc',
            expira_em: '2027-01-01T12:00:00-03:00',
            exigir_pin: false,
            expor_provas: false,
        },
        meta: { versao: 'p4208-v1' },
    });
    assert.equal(criado.id, 'l9');
    assert.equal(criado.numero, 'PED-0001');
    assert.equal(criado.token, 'abc');

    const aud = helper.normalizarAuditoriaRastreio({
        data: [
            {
                id: 'a1',
                acao: 'link.criado',
                recurso: 'link',
                ator_tipo: 'api_key',
                ator_uuid: 'uuid-1',
                criado_em: '2026-12-31T12:00:00-03:00',
                detalhes_redigidos: { numero: 'PED-0001', expira_em: '2027-01-01T12:00:00-03:00', exigir_pin: true, expor_provas: false },
            },
        ],
        meta: { total: 3, proximo_cursor: 'a0' },
    });
    assert.equal(aud.itens[0].detalhes_redigidos.numero, 'PED-0001');
    assert.equal(aud.total, 3);
    assert.equal(aud.proximo_cursor, 'a0');
});

test('auxiliar de links envia só as chaves do contrato e PIN apenas quando exigido', () => {
    assert.deepEqual(helper.montarCorpoLink({ validade_minutos: 1440, exigir_pin: false, pin: '123456', expor_provas: false }), {
        validade_minutos: 1440,
        exigir_pin: false,
        expor_provas: false,
    });
    assert.deepEqual(helper.montarCorpoLink({ validade_minutos: 60, exigir_pin: true, pin: '123456', expor_provas: false }), {
        validade_minutos: 60,
        exigir_pin: true,
        expor_provas: false,
        pin: '123456',
    });
    assert.equal(helper.montarQuery08({ status: 'todos', motorista: '', cursor: null, limite: 50 }), '?limite=50');
});

test('requisitar08: same-origin, CSRF+Idempotency-Key em mutações, sem em GET, 204 e erro tipado', async () => {
    const stub = stubFetch(async (url, opts, calls) => {
        if (url.includes('/links/l1') && opts.method === 'DELETE') return respostaJson(null, 204);
        if (url.includes('/pedidos/PED-0001/links'))
            return respostaJson(
                {
                    data: {
                        id: 'l2',
                        numero: 'PED-0001',
                        url: 'https://exemplo.invalid/public/tracking/PED-0001?token=tok',
                        token: 'tok',
                        expira_em: '2027-01-01T12:00:00-03:00',
                        exigir_pin: false,
                        expor_provas: false,
                    },
                },
                201
            );
        if (url.includes('/live') && calls.length >= 4) return respostaJson({ error: 'Muitas requisições.', codigo: 'muitas_requisicoes' }, 429, { 'Retry-After': '25' });
        if (url.includes('/live')) return respostaJson({ data: [], meta: { gerado_em: '2026-12-31T12:00:00-03:00' } });
        return respostaJson({ data: [] });
    });
    try {
        await helper.carregarAoVivo({ status: 'todos' }, { csrf_token: 'csrf-1' });
        assert.equal(stub.calls[0].method, 'GET');
        assert.equal(stub.calls[0].headers['X-CSRF-Token'], undefined);
        assert.equal(stub.calls[0].headers['Idempotency-Key'], undefined);
        assert.equal(stub.calls[0].credentials, 'same-origin');
        assert.equal(stub.calls[0].cache, 'no-store');
        assert.match(stub.calls[0].url, /^\/api\/v1\/expedicao\/rastreio\/live$/);

        const criado = await helper.criarLinkRastreio('PED-0001', { validade_minutos: 1440, exigir_pin: true, pin: '123456', expor_provas: false }, { csrf_token: 'csrf-1' });
        assert.equal(criado.id, 'l2');
        const chamadaPost = stub.calls[1];
        assert.equal(chamadaPost.method, 'POST');
        assert.equal(chamadaPost.headers['X-CSRF-Token'], 'csrf-1');
        assert.match(chamadaPost.headers['Idempotency-Key'], /^[A-Za-z0-9_.:-]{8,200}$/);
        assert.equal(chamadaPost.headers['Content-Type'], 'application/json');
        assert.deepEqual(JSON.parse(chamadaPost.body), { validade_minutos: 1440, exigir_pin: true, expor_provas: false, pin: '123456' });

        const revogado = await helper.revogarLinkRastreio('l1', { csrf_token: 'csrf-1' });
        assert.deepEqual(revogado, { revogado: true });
        assert.equal(stub.calls[2].method, 'DELETE');
        assert.equal(stub.calls[2].headers['X-CSRF-Token'], 'csrf-1');
        assert.ok(stub.calls[2].headers['Idempotency-Key']);

        await assert.rejects(
            () => helper.carregarAoVivo({}, { csrf_token: 'csrf-1' }),
            (e) => {
                assert.equal(e.name, 'ErroP4208');
                assert.equal(e.status, 429);
                assert.equal(e.code, 'muitas_requisicoes');
                assert.equal(e.retryAfter, 25);
                return true;
            }
        );
    } finally {
        stub.restore();
    }
});

test('mensagens de erro são PT-BR humanas, sem código/slug cru, com as cópias do D-9', () => {
    const proibidos = [
        'modulo_desativado',
        'nao_encontrado',
        'payload_invalido',
        'provas_desabilitadas',
        'pedido_fora_de_rota',
        'limite_de_links',
        'janela_invalida',
        'filtro_invalido',
        'forbidden_role',
        'muitas_requisicoes',
        'indisponivel',
        'dispatched',
        'started',
    ];
    const casos = [
        helper.mensagemErroAoVivo({ status: 401 }),
        helper.mensagemErroAoVivo({ status: 403 }),
        helper.mensagemErroAoVivo({ status: 503 }),
        helper.mensagemErroAoVivo({ status: 422, code: 'janela_invalida' }, { desde: '2026-12-31T12:00:00Z', ate: '2026-12-31T11:00:00Z' }),
        helper.mensagemErroAoVivo({ status: 422, code: 'janela_invalida' }, { desde: '2026-12-30T00:00:00Z', ate: '2026-12-31T12:00:00Z' }),
        helper.mensagemErroLinks({ status: 403 }),
        helper.mensagemErroLinks({ status: 503 }),
        helper.mensagemErroAuditoriaRastreio({ status: 503 }),
        helper.mensagemErroCriarLink({ status: 403 }),
        helper.mensagemErroCriarLink({ status: 409, code: 'pedido_fora_de_rota' }),
        helper.mensagemErroCriarLink({ status: 409, code: 'limite_de_links', message: 'Limite de links ativos por pedido atingido.' }),
        helper.mensagemErroCriarLink({ status: 409, code: 'limite_de_links', message: 'Limite de links ativos por organização atingido.' }),
        helper.mensagemErroCriarLink({ status: 422, code: 'provas_desabilitadas' }),
        helper.mensagemErroCriarLink({ status: 429 }),
        helper.mensagemErroRevogarLink({ status: 404 }),
    ];
    for (const msg of casos) {
        assert.equal(typeof msg, 'string');
        assert.ok(msg.length > 0);
        for (const p of proibidos) assert.equal(msg.includes(p), false, `mensagem não pode conter ${p}: ${msg}`);
    }
    assert.equal(helper.mensagemErroAoVivo({ status: 403 }), 'Você não tem permissão para ver a operação ao vivo. Peça a um gestor da sua organização.');
    assert.equal(
        helper.mensagemErroAoVivo({ status: 422, code: 'janela_invalida' }, { desde: '2026-12-31T12:00:00Z', ate: '2026-12-31T11:00:00Z' }),
        'A data inicial não pode ser posterior à final.'
    );
    assert.equal(helper.mensagemErroAoVivo({ status: 422, code: 'janela_invalida' }, { desde: '2026-12-30T00:00:00Z', ate: '2026-12-31T12:00:00Z' }), 'O período máximo é de 24 horas.');
    assert.equal(helper.mensagemErroAoVivo({ status: 404, code: 'modulo_desativado' }), 'Este recurso não está ativado para esta organização');
    assert.equal(
        helper.mensagemErroCriarLink({ status: 409, code: 'limite_de_links', message: 'Limite de links ativos por pedido atingido.' }),
        'Este pedido já tem 3 links ativos. Revogue um link antes de criar outro.'
    );
    assert.equal(
        helper.mensagemErroCriarLink({ status: 409, code: 'limite_de_links', message: 'Limite de links ativos por organização atingido.' }),
        'A organização atingiu o limite de links ativos. Revogue links antigos.'
    );
    assert.equal(helper.mensagemErroCriarLink({ status: 422, code: 'provas_desabilitadas' }), 'A exposição de comprovantes não está habilitada.');
    assert.equal(helper.mensagemErroRevogarLink({ status: 404 }), 'Link não encontrado.');
    assert.equal(helper.mensagemErroCriarLink({ status: 429 }), 'Muitas tentativas. Aguarde um momento e tente novamente.');

    const campos = helper.errosCampoLink({ pin: 'invalid', validade_minutos: 'fora', exigir_pin: 'x', expor_provas: 'y' });
    assert.deepEqual(campos, {
        pin: 'O PIN deve ter exatamente 6 dígitos.',
        validade_minutos: 'Escolha uma validade entre 15 minutos e 7 dias.',
        exigir_pin: 'Informe se o link deve exigir PIN.',
        expor_provas: 'A exposição de comprovantes não está habilitada.',
    });
});

test('auditoria humanizada: ações, atores e detalhes redigidos sem UUID/JSON cru', () => {
    assert.equal(helper.rotuloAcaoAuditoriaRastreio('link.criado'), 'Link de rastreio criado');
    assert.equal(helper.rotuloAcaoAuditoriaRastreio('link.revogado'), 'Link de rastreio revogado');
    assert.equal(helper.rotuloAcaoAuditoriaRastreio('live.consultado'), 'Consulta à operação ao vivo');
    assert.equal(helper.rotuloAcaoAuditoriaRastreio('publico.consultado'), 'Consulta pública ao rastreio');
    assert.equal(helper.rotuloAcaoAuditoriaRastreio('acao.desconhecida'), 'Outro');
    assert.equal(helper.rotuloAtorAuditoriaRastreio('usuario'), 'Usuário');
    assert.equal(helper.rotuloAtorAuditoriaRastreio('api_key'), 'Chave de API da organização');
    assert.equal(helper.rotuloAtorAuditoriaRastreio('sistema'), 'Serviço interno');
    assert.equal(helper.rotuloAtorAuditoriaRastreio('publico'), 'Público');
    assert.equal(helper.rotuloAtorAuditoriaRastreio('x'), 'Outro');
    const detalhes = helper.detalhesAuditoriaHumanos({
        numero: 'PED-0001',
        expira_em: '2027-01-01T12:00:00-03:00',
        exigir_pin: true,
        expor_provas: false,
        limite: 50,
        resultados: 2,
        status: 'dispatched',
        token: 'nao-pode-aparecer',
        pin: '123456',
        uuid: 'abc',
    });
    assert.deepEqual(
        detalhes.map((d) => d.rotulo),
        ['Pedido', 'Expira em', 'Exige PIN', 'Comprovantes', 'Limite', 'Resultados', 'Status']
    );
    assert.equal(detalhes[0].valor, 'PED-0001');
    assert.equal(detalhes[1].valor, '01/01/2027 12:00 (UTC−03:00)');
    assert.equal(detalhes[2].valor, 'Sim');
    assert.equal(detalhes[3].valor, 'Não');
    assert.equal(detalhes[4].valor, '50');
    assert.equal(detalhes[6].valor, 'Despachado');
    assert.equal(JSON.stringify(detalhes).includes('nao-pode-aparecer'), false);
    assert.equal(JSON.stringify(detalhes).includes('123456'), false);
    assert.equal(JSON.stringify(detalhes).includes('uuid'), false);
});

test('componente: portal no body, abas acessíveis, switch de polling, foco e cópias do D-9', () => {
    assert.match(componentHbs, /data-settings-ignore/);
    assert.match(componentHbs, /\{\{#in-element this\.dialogHost insertBefore=null\}\}/);
    assert.match(componentHbs, /role="dialog"/);
    assert.match(componentHbs, /aria-modal="true"/);
    assert.equal((componentHbs.match(/data-foco-inicial/g) ?? []).length, 4);
    assert.equal((componentHbs.match(/role="tab"/g) ?? []).length, 3);
    assert.equal((componentHbs.match(/aria-controls=\{\{if \(eq this\.aba/g) ?? []).length, 3);
    assert.equal((componentHbs.match(/tabindex=\{\{if \(eq this\.aba/g) ?? []).length, 3);
    assert.match(componentHbs, /role="switch"/);
    assert.match(componentHbs, /aria-checked=\{\{if this\.autoAtualizar "true" "false"\}\}/);
    assert.match(componentJs, /POLLING_MS = 10000|POLLING_MS,/);
    assert.match(helperSource, /export const POLLING_MS = 10000;/);
    assert.match(componentHbs, /Atualização automática a cada 10 s/);
    assert.match(componentHbs, /Atualização pausada/);
    assert.match(componentHbs, /Atualizar agora/);
    assert.match(componentHbs, /Atualizado às \{\{this\.atualizadoAs\}\}/);

    const literais = [
        'Pedidos em rota da sua organização com a última posição conhecida do motorista.',
        'Este recurso não está ativado para esta organização',
        'Fale com o administrador da sua organização para ativar este recurso.',
        'Nenhum motorista ou veículo em operação agora.',
        'Pedidos em rota aparecem aqui com a última posição do motorista.',
        'Sem sinal recente',
        'Sem posição na janela',
        'Posições do pedido {{this.posicoesPedidoNumero}}',
        'Nenhuma posição registrada no período.',
        'Pedido não encontrado.',
        'O pedido pode ter saído de rota.',
        'Rumo:',
        'Velocidade:',
        'Latitude, longitude:',
        'Nenhum link de rastreio criado ainda.',
        'Última consulta',
        'Criar link de rastreio',
        'O PIN deve ter exatamente 6 dígitos. Compartilhe o PIN separadamente do link.',
        'Expor comprovantes de entrega',
        'Disponível somente após aprovação de privacidade.',
        'Criando…',
        'Link criado',
        'Copie o link agora. Por segurança, ele não será exibido novamente.',
        'Copiar link',
        'Link copiado.',
        'Concluir',
        'Revogar link de rastreio?',
        'O link deixa de funcionar imediatamente para quem o recebeu. Esta ação não pode ser desfeita.',
        'Revogando…',
        'Revogar link',
        'Quantidade de registros (1 a 200)',
        'Nenhuma alteração registrada ainda.',
    ];
    for (const literal of literais) {
        assert.ok(componentHbs.includes(literal), `faltou o literal: ${literal}`);
    }
    assert.equal(helper.MENSAGENS.notaLeitura, 'Você tem acesso de leitura. Só um gestor pode criar ou revogar links de rastreio.');
    assert.match(componentJs, /get notaLeitura\(\) \{\s*return MENSAGENS\.notaLeitura;/);
    assert.equal(
        helper.MENSAGENS.registroSomenteLeitura,
        'Registro somente leitura: as alterações são registradas em sequência e não podem ser editadas nem excluídas. Mostra apenas alterações desta organização.'
    );
    assert.match(componentJs, /get textoRegistroSomenteLeitura\(\) \{\s*return MENSAGENS\.registroSomenteLeitura;/);
    assert.equal(helper.STATUS_AO_VIVO.map((s) => s.rotulo).join('|'), 'Todos em rota|Despachado|Iniciado');
    assert.equal(helper.STATUS_AO_VIVO.map((s) => s.valor).join('|'), 'todos|dispatched|started');
    assert.equal(componentHbs.includes('append-only'), false);
    assert.equal(componentHbs.includes('Live Operations'), false);
    assert.equal(componentHbs.includes('Fleetbase'), false);
    assert.equal(componentHbs.includes('localStorage'), false);
    assert.equal(componentHbs.includes('googleapis'), false);
    assert.match(componentHbs, /role="switch"[\s\S]*?aria-checked=\{\{if this\.exigirPinLink "true" "false"\}\}[\s\S]*?Exigir PIN/);
    assert.match(componentHbs, /id="nexus-p42-08-pin"[\s\S]*?type="password"[\s\S]*?inputmode="numeric"[\s\S]*?maxlength="6"[\s\S]*?pattern="\[0-9\]\{6\}"/);
    assert.match(componentHbs, /class="nexus-p42-08-switch"[\s\S]*?disabled[\s\S]*?Expor comprovantes de entrega/);
    assert.match(componentHbs, /<textarea id="nexus-p42-08-link-url" readonly/);
    assert.match(componentJs, /'Link revogado\.'/);
    assert.match(componentJs, /'Exige PIN'/);
    assert.match(componentJs, /'Sem PIN'/);
    assert.match(componentJs, /'Nunca consultado'/);
    assert.match(componentJs, /Última consulta em /);
    assert.equal(componentJs.includes('localStorage'), false);
    assert.equal(componentJs.includes('sessionStorage'), false);
    assert.equal(componentJs.includes('console.log'), false);
    assert.match(componentJs, /this\.linkCriado = null/);
    assert.match(componentJs, /this\.pinLink = ''/);
    assert.match(componentJs, /error\?\.status === 404|e\.status === 404/);
    assert.match(componentJs, /e\.status === 404 && e\.code === 'modulo_desativado'/);
});

test('componente: filtros e datas custom, validação de limite 1..200 sem chamar API, papéis', () => {
    assert.equal(helper.STATUS_AO_VIVO[1].valor, 'dispatched');
    assert.equal(helper.STATUS_AO_VIVO[1].rotulo, 'Despachado');
    assert.equal(helper.STATUS_AO_VIVO[2].valor, 'started');
    assert.equal(helper.STATUS_AO_VIVO[2].rotulo, 'Iniciado');
    assert.match(componentHbs, /Todos os motoristas/);
    assert.match(componentHbs, /type="datetime-local"/);
    assert.match(componentJs, /periodo\.segundos !== 900/);
    assert.match(componentJs, /Informe as datas inicial e final/);
    assert.match(componentJs, /_auditoriaLimiteUsado = 50;/);
    assert.match(componentJs, /Number\(bruto\) < LIMITE_AUDITORIA_MIN \|\| Number\(bruto\) > LIMITE_AUDITORIA_MAX/);
    assert.match(componentJs, /Informe um número inteiro entre \$\{LIMITE_AUDITORIA_MIN\} e \$\{LIMITE_AUDITORIA_MAX\}\./);
    assert.match(componentJs, /get podeGerir\(\) \{\s*return this\.papel === 'manager';/);
    assert.match(componentHbs, /\{\{#if this\.podeGerir\}\}[\s\S]*?Criar link/);
    assert.match(componentHbs, /\{\{#if link\.podeRevogar\}\}[\s\S]*?Revogar/);
    assert.match(componentJs, /abrirCriarLink\(itemOriginal, event\) \{\s*if \(!itemOriginal \|\| !this\.podeGerir\) return;/);
    assert.match(componentJs, /abrirRevogar\(item, event\) \{\s*if \(!item \|\| !this\.podeGerir\) return;/);
    assert.equal(componentHbs.includes('data-test-p4208-criar-link'), true);
    assert.match(componentJs, /exigir_pin: this\.exigirPinLink/);
    assert.equal(componentHbs.includes('<input id="nexus-p42-08-exigir-pin"'), false);
    assert.match(componentJs, /expor_provas: false/);
});

test('mapa: pins só com posição real, desatualizada com contorno distinto, OSM atribuído, falha S-11', () => {
    assert.match(mapJs, /window\.L \|\| window\.leaflet/);
    assert.match(mapJs, /tile\.openstreetmap\.org/);
    assert.match(mapJs, /tileerror/);
    assert.match(mapJs, /is-sem-sinal/);
    assert.match(mapJs, /is-ok/);
    assert.match(mapJs, /!item\.sem_posicao/);
    assert.match(mapJs, /divIcon/);
    assert.match(mapJs, /Nenhum pedido com posição na janela\./);
    assert.match(mapHbs, /Nenhum pedido com posição na janela\.|semPinTexto/);
    assert.match(mapHbs, /Não foi possível carregar o mapa\./);
    assert.match(mapHbs, /A lista continua disponível\./);
    assert.match(mapHbs, /OpenStreetMap contributors/);
    assert.match(mapHbs, /Sem sinal recente/);
    assert.match(mapHbs, /role="region"/);
    assert.equal(mapHbs.includes('Live Operations'), false);
    assert.equal(mapHbs.includes('googleapis'), false);
});

test('roteamento e menu: item só com a flag ativa, rota direta existe, serviço reativo cobre as duas flags', () => {
    assert.match(serviceJs, /FLAG_RASTREIO = 'p4_2_08_rastreio'/);
    assert.match(serviceJs, /@tracked rastreioAtivo = false;/);
    assert.match(serviceJs, /if \(flag === FLAG_RASTREIO\) this\.rastreioAtivo = Boolean\(habilitada\);/);
    assert.match(serviceJs, /flag\.flag === FLAG_RASTREIO/);
    assert.match(
        scopeJs,
        /if \(flagsService\.rastreioAtivo\) \{\s*pages\.push\(\{ id: 'operacao-ao-vivo', title: 'Operação ao vivo', route: 'console\.settings\.operacao-ao-vivo', icon: 'satellite-dish' \}\);/
    );
    assert.match(scopeJs, /if \(flagsService\.relatoriosAtivo\)/);
    assert.match(routerJs, /this\.route\('operacao-ao-vivo'\);/);
    assert.match(routerMapJs, /this\.route\('operacao-ao-vivo'\);/);
    assert.match(templateHbs, /<Settings::Page @title="Operação ao vivo" @wide=\{\{true\}\}>/);
    assert.match(templateHbs, /<NexusP4208::OperacaoAoVivo \/>/);
    assert.match(routeJs, /extends Route/);
});

test('CSS: só tokens --fb-*, breakpoint 390 e alvos 44px, sem overflow/hex', () => {
    assert.match(css, /^\/\* Modificado\/adicionado pela Expedição Nexus/m);
    assert.ok((css.match(/var\(--fb-/g) ?? []).length > 25);
    assert.equal(/#[0-9a-fA-F]{3,6}\b/.test(css), false);
    assert.match(css, /@media \(width <= 1023px\)/);
    assert.match(css, /min-height: 44px;/);
    assert.match(css, /\.nexus-p42-08 \{\s*display: flex;[\s\S]*?min-width: 0;/);
    assert.match(css, /\.nexus-p42-08-modal-backdrop \{\s*position: fixed;[\s\S]*?z-index: var\(--fb-z-modal/);
    assert.match(css, /\.nexus-p42-08-map-canvas/);
    assert.match(css, /prefers-reduced-motion/);
    assert.match(css, /\.nexus-p42-08-pin\.is-sem-sinal/);
});
