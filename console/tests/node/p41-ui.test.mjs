/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P4.1 UI/F2). */
// Testes de regressão dos 7 complementos P4.1 no console: helper puro
// (mesmo contrato p4.1.2 do BFF, sem regra no cliente, sem chave) e template.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const consoleRoot = join(here, '..', '..');
const engineRoot = join(consoleRoot, 'node_modules', '@fleetbase', 'fleetops-engine', 'addon');
const helperPath = join(engineRoot, 'utils', 'nexus-p41.js');
const hbsPath = join(engineRoot, 'components', 'nexus-p41', 'panel.hbs');
const panelPath = join(engineRoot, 'components', 'nexus-p41', 'panel.js');

const helperSource = readFileSync(helperPath, 'utf8');
const hbs = readFileSync(hbsPath, 'utf8');
const panelSource = readFileSync(panelPath, 'utf8');
const helper = await import(`data:text/javascript;base64,${Buffer.from(helperSource, 'utf8').toString('base64')}`);

test('caminhoSeguro só aceita caminho relativo same-origin', () => {
    assert.equal(helper.caminhoSeguro('/api/v1/expedicao-bff/cargas/c1/selecao'), '/api/v1/expedicao-bff/cargas/c1/selecao');
    for (const ruim of ['//evil.example/x', 'https://evil.example/x', '/\\evil.example', '/ok\n', '/ok\\x', '', null, undefined]) {
        assert.equal(helper.caminhoSeguro(ruim), null, `deveria recusar ${JSON.stringify(ruim)}`);
    }
});

test('valores em reais são formatados/interpretados sem regra de negócio', () => {
    assert.equal(helper.formatarCentavos(123456).replace(/\u00a0/g, ' '), 'R$ 1.234,56');
    assert.equal(helper.centavosParaTexto(123456), '1234,56');
    assert.equal(helper.paraCentavos('1.234,56'), 123456);
    assert.equal(helper.paraCentavos('R$ 12,34'), 1234);
    assert.equal(helper.paraCentavos(''), 0);
    assert.ok(Number.isNaN(helper.paraCentavos('abc')));
    assert.ok(Number.isNaN(helper.paraCentavos('-5')));
});

test('normalizadores preservam o envelope do servidor (zero regra no cliente)', () => {
    const selecao = helper.normalizarSelecao({ selecionados: 200, limite: 200 });
    assert.deepEqual(selecao, { selecionados: 200, limite: 200 });
    const sep = helper.normalizarSeparacao({ total: 7, conferidos: 2, a_separar: 1, itens: [{ order_id: 'o1', numero: 'P-1', status: 'a_separar', reconferir: true, motivo: 'Mercos alterado', total_cents: 1000 }] });
    assert.equal(sep.total, 7);
    assert.equal(sep.conferidos, 2);
    assert.equal(sep.a_separar, 1);
    assert.equal(sep.itens[0].status, 'a_separar');
    const pub = helper.normalizarPublicacao({ status: 'montando', versao: 9, primeira_publicacao: true, gate: { liberado: false, pendencias: [{ regra: 'separacao', recurso: 'o1', motivo: 'Pendente', como_resolver: 'Separar' }] }, aviso_whatsapp: { primeira_publicacao: true, estado: 'na_fila', motivo: null } });
    assert.equal(pub.versao, 9);
    assert.equal(pub.primeira_publicacao, true);
    assert.equal(pub.gate.liberado, false);
    assert.equal(pub.aviso_whatsapp.estado, 'na_fila');
    const end = helper.normalizarEndereco({ endereco: 'Rua Sintética, 10', latitude: null, longitude: null, fonte: 'cnefe', precisao: 'pino_aproximado', mapa: { provedor: 'osm', degradado: true, motivo_degradacao: 'Sem chave', atribuicao: '© OpenStreetMap contributors', mapa_url: null }, entrada_confirmada_em: null, entrada_confirmada_por: null, recuperacao: { fonte: 'receita', confianca: 0.42 } });
    assert.equal(end.precisao, 'pino_aproximado');
    assert.equal(end.mapa.degradado, true);
    assert.equal(end.mapa.mapa_url, null);
    const ends = helper.normalizarEnderecos({ total: 1, itens: [{ destination_id: 'd1', order_ids: ['o1'], endereco: end }] });
    assert.equal(ends.itens[0].order_ids[0], 'o1');
    const ped = helper.normalizarPedidoComercial({ numero: 'PC-9', itens: [], total_cents: 9990, moeda: 'BRL', condicao_pagamento: null, situacao_fiscal: 'Nota autorizada', documento_fiscal_url: '/api/v1/expedicao-bff/orders/o1/documento-fiscal', pedido_url: '/app/pedidos/o1', reconferir: { motivo: 'Alterado' } });
    assert.equal(ped.total_cents, 9990);
    assert.equal(ped.reconferir.motivo, 'Alterado');
    const fech = helper.normalizarFechamento({ conferido_em: null, conferido_por: null, conciliado_em: null, conciliado_por: null, conferente_caixa: null, observacao: null, pedidos: [{ order_id: 'o1', numero: 'P-1', total_cents: 1000, conferido: false }], linhas: { dinheiro_em_especie_contado_cents: 1000 }, totais: { total_liquido_entregue_ao_caixa_cents: 123456, diferenca_cents: -500, situacao: 'falta' }, pdfs: { romaneio_url: null, fechamento_url: null } });
    assert.equal(fech.totais.total_liquido_entregue_ao_caixa_cents, 123456);
    assert.equal(fech.totais.diferenca_cents, -500);
    assert.equal(fech.totais.situacao, 'falta');
    const conc = helper.normalizarConciliacao({ ja_conciliada: false, baixados: 0, em_aberto: 4, total_baixado_cents: 0, linhas: [{ order_id: 'o1', numero: 'P-1', resultado: 'em_aberto', valor_cents: null, motivo: 'Não foi marcado como pago no fechamento.', saldo_restante_cents: 1000 }] });
    assert.equal(conc.em_aberto, 4);
    assert.equal(conc.linhas[0].resultado, 'em_aberto');
});

test('rótulos de fonte, precisão e aviso são PT-BR e explícitos', () => {
    assert.equal(helper.labelFonte('google_maps'), 'Google Maps');
    assert.equal(helper.labelFonte('cnefe'), 'CNEFE');
    assert.equal(helper.labelFonte('receita'), 'Receita');
    assert.equal(helper.labelFonte('openstreetmap'), 'OpenStreetMap');
    assert.equal(helper.labelFonte('openfreemap'), 'OpenFreeMap');
    assert.equal(helper.labelPrecisao('porta'), 'Porta');
    assert.equal(helper.labelPrecisao('pino_aproximado'), 'Pino aproximado');
    assert.equal(helper.labelPrecisao('pino_confirmado'), 'Pino confirmado');
    assert.equal(helper.labelEstadoAviso('na_fila'), 'Na fila');
    assert.equal(helper.labelEstadoAviso('enviado'), 'Enviado');
    assert.equal(helper.labelEstadoAviso('falhou'), 'Falhou');
});

test('template cobre os 7 complementos com os literais do adendo', () => {
    const literais = [
        'Limite de 200 pedidos atingido. Remova um pedido selecionado para incluir outro.',
        'Ler código ou número do pedido',
        'Separar todos',
        'Nenhum pedido pendente de separação.',
        'Tudo conferido. A rota pode começar.',
        'A rota só sai com tudo conferido.',
        'Na primeira publicação, os clientes recebem o aviso por WhatsApp.',
        'Esta rota já foi publicada. Republicar não envia novo aviso por WhatsApp.',
        'Endereço registrado na carga; alterações no cadastro do cliente não mudam este registro.',
        'Sem posição recebida',
        'Confirmado por quem entregou',
        'Ainda não confirmada por quem entregou.',
        'Preço, itens e dados fiscais vêm do pedido comercial e não podem ser editados aqui.',
        'Sem itens informados',
        'Fechamento de caixa',
        'As oito linhas do romaneio — com a conta feita na hora.',
        'Dinheiro em espécie contado',
        'Comprovantes de PIX',
        'Canhotos de cartão (débito/crédito)',
        'Cheques recebidos',
        'Boletos entregues / assinados',
        'Vale ao motorista (adiantamento)',
        'Combustível / pedágio',
        'Outras despesas autorizadas de viagem',
        'Total líquido entregue ao caixa',
        'O caixa bateu.',
        'Gravar não dá baixa nos pedidos — só registra a conferência.',
        'Conciliar fechamento?',
        'Evento registrado',
        'Rota publicada.',
    ];
    const fontesVisiveis = `${hbs}\n${panelSource}\n${helperSource}`;
    for (const literal of literais) assert.ok(fontesVisiveis.includes(literal), `literal ausente: ${literal}`);
});

test('fora do escopo: nenhuma checagem Google, chave ou URL absoluta no painel', () => {
    for (const fonte of [helperSource, panelSource, hbs]) {
        assert.doesNotMatch(fonte, /Checagem Google|google-checks|sem_ficha_google|AIza[0-9A-Za-z_-]{10,}|EXPEDICAO_GOOGLE_MAPS_SERVER_KEY/i);
        assert.doesNotMatch(fonte, /maps\.googleapis\.com|googleapis\.com\/maps/i);
        assert.doesNotMatch(fonte, /console\.log\(/);
    }
    assert.doesNotMatch(panelSource, /localStorage|sessionStorage/);
    assert.doesNotMatch(panelSource, /X-ORG|X-Organization|company_uuid|organization_id/i);
});

test('pedido comercial/fiscal é somente leitura no template', () => {
    const inicio = hbs.indexOf('data-test-p41-comercial');
    const fim = hbs.indexOf('{{! AD-P4.1-02', inicio);
    assert.ok(inicio > 0 && fim > inicio);
    const bloco = hbs.slice(inicio, fim);
    assert.doesNotMatch(bloco, /<input|<textarea|<select|contenteditable/i);
    assert.match(bloco, /Ver carga|Documento fiscal/);
});

test('gate usa só o campo liberado do servidor (sem recalcular separação no cliente)', () => {
    assert.match(panelSource, /get gateBloqueado\(\) \{\n\s+if \(!this\.publicacao \|\| !this\.gatePublicacao\) return true;\n\s+return !this\.gatePublicacao\.liberado;/);
    assert.doesNotMatch(panelSource, /get gateBloqueado\(\)[^}]*a_separar/s);
});

test('fechamento usa servidor para totais/diferença e aviso não promete envio em republicação', () => {
    assert.match(panelSource, /totaisTotalTexto/);
    assert.match(panelSource, /totaisDiferencaTexto/);
    assert.doesNotMatch(panelSource, /somar|reduce\(/);
    assert.match(panelSource, /Republicar não envia novo aviso por WhatsApp/);
});

test('conciliar não envia lista vazia e não marca pagamento por omissão', () => {
    assert.match(panelSource, /const confirmacoes = \(this\.fechamentoPedidos \?\? \[\]\)\.map\(\(pedido\) => \(\{ order_id: pedido\.order_id, pago: false \}\)\);/);
    assert.match(panelSource, /if \(!confirmacoes\.length\)/);
    assert.match(panelSource, /Conciliação sem baixa: nenhum pedido marcado como pago\./);
    assert.match(panelSource, /conciliacao\.baixados > 0 \? 'Fechamento conciliado\.' :/);
});

test('correções de Design: busca sem contradição, fallback em erro de imagem, erro sem código cru, foco/teclado', () => {
    assert.match(panelSource, /if \(sep\.total === 0\) return 'Sem pedidos para separar';\s+if \(this\.filtroBusca\.trim\(\) && this\.separacaoItens\.length === 0\) return 'Nenhum pedido encontrado para a busca\.';/);
    assert.match(panelSource, /mostrarMapa\(end, chave\)[\s\S]{0,160}this\.mapasFalhos\?\.\[chave/);
    assert.match(panelSource, /Corrija os campos destacados no caixa\./);
    assert.match(panelSource, /focarPrimeiroInvalido\(\)[\s\S]{0,260}next\(\(\) =>/);
    assert.match(panelSource, /tratarTecladoModal\(event\)[\s\S]{0,700}event\.key !== 'Tab'/);
    assert.match(panelSource, /devolverFoco\(\)[\s\S]{0,260}this\.gatilhoFoco/);
    assert.match(hbs, /this\.tratarTecladoModal/);
    assert.doesNotMatch(panelSource, /this\.fecharComEsc/);
});

test('rotas F1/F2 do BFF: leitura paralela por bloco, ordem e cabeçalhos de mutação', async () => {
    const calls = [];
    const respostas = {
        'GET /api/v1/expedicao-bff/cargas/c1/selecao': { data: { selecionados: 4, limite: 200 } },
        'GET /api/v1/expedicao-bff/cargas/c1/separacao': { data: { total: 4, conferidos: 1, a_separar: 3, itens: [] } },
        'GET /api/v1/expedicao-bff/cargas/c1/publicacao': { data: { status: 'montando', versao: 7, primeira_publicacao: true, gate: { liberado: false, pendencias: [] }, aviso_whatsapp: null } },
        'GET /api/v1/expedicao-bff/cargas/c1/enderecos': { data: { total: 0, itens: [] } },
        'GET /api/v1/expedicao-bff/cargas/c1/fechamento': { data: { conferido_em: null, conferido_por: null, conciliado_em: null, conciliado_por: null, conferente_caixa: null, observacao: null, pedidos: [], linhas: {}, totais: null, pdfs: { romaneio_url: null, fechamento_url: null } } },
        'GET /api/v1/expedicao-bff/cargas/c1/timeline': { data: [] },
        'GET /api/v1/expedicao-bff/orders/o1/comercial-fiscal': { data: { numero: 'PC-1', itens: [], total_cents: 100, moeda: 'BRL', condicao_pagamento: null, situacao_fiscal: null, documento_fiscal_url: null, pedido_url: null, reconferir: null } },
        'GET /api/v1/expedicao-bff/cargas/c1/timeline-order': { data: [] },
    };
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url, opts = {}) => {
        const key = `${opts.method || 'GET'} ${url}`;
        calls.push({ key, headers: opts.headers || {}, body: opts.body || null });
        if (url.endsWith('/cargas/c1/enderecos') && calls.some((c) => c.key === 'ORDER_ENDEREcos')) {
            // no-op
        }
        const body = respostas[key] ?? { data: { ok: true } };
        return { ok: true, status: 200, async json() { return body; } };
    };
    try {
        const r = await helper.buscarCargaComplementos({ id: 'c1', ctx: { csrf_token: 'tok' } });
        assert.equal(r.selecao.selecionados, 4);
        assert.equal(r.separacao.a_separar, 3);
        assert.equal(r.publicacao.versao, 7);
        assert.equal(r.publicacao.primeira_publicacao, true);
        assert.deepEqual(r.erros, {});
        for (const rota of ['selecao', 'separacao', 'publicacao', 'enderecos', 'fechamento', 'timeline']) {
            assert.ok(calls.some((c) => c.key === `GET /api/v1/expedicao-bff/cargas/c1/${rota}`), rota);
        }
        calls.length = 0;
        const pub = await helper.publicarCarga({ id: 'c1', versao: 7, ctx: { csrf_token: 'tok' } });
        assert.ok(pub);
        const reqPub = calls.find((c) => c.key === 'POST /api/v1/expedicao-bff/cargas/c1/publicar');
        assert.ok(reqPub);
        assert.equal(reqPub.body, JSON.stringify({ versao: 7 }));
        assert.equal(reqPub.headers['X-CSRF-Token'], 'tok');
        assert.ok(/^[A-Za-z0-9._:-]{8,200}$/.test(reqPub.headers['Idempotency-Key']));
        calls.length = 0;
        await helper.salvarFechamentoApi({ id: 'c1', ctx: { csrf_token: 'tok' }, body: { linhas: {}, conferidos: [], conferente_nome: null, observacao: null } });
        assert.ok(calls.some((c) => c.key === 'PUT /api/v1/expedicao-bff/cargas/c1/fechamento' && c.headers['X-CSRF-Token'] === 'tok'));
        calls.length = 0;
        await helper.conciliarCargaApi({ id: 'c1', ctx: { csrf_token: 'tok' }, confirmacoes: [{ order_id: 'o1', pago: false }] });
        const reqConc = calls.find((c) => c.key === 'POST /api/v1/expedicao-bff/cargas/c1/conciliar');
        assert.ok(reqConc);
        assert.equal(reqConc.body, JSON.stringify({ confirmacoes: [{ order_id: 'o1', pago: false }] }));
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test('pedido: busca comercial-fiscal, endereço da parada que contém o pedido e timeline da carga', async () => {
    const calls = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url, opts = {}) => {
        calls.push({ url, method: opts.method || 'GET' });
        let body = { data: {} };
        if (url.endsWith('/orders/o1/comercial-fiscal')) body = { data: { numero: 'PC-1', itens: [{ descricao: 'Item', quantidade: 1, total_cents: 100 }], total_cents: 100, moeda: 'BRL', condicao_pagamento: null, situacao_fiscal: null, documento_fiscal_url: null, pedido_url: null, reconferir: null } };
        if (url.endsWith('/cargas/c1/enderecos')) body = { data: { total: 2, itens: [
            { destination_id: 'd1', order_ids: ['outro'], endereco: { endereco: 'Rua A', latitude: null, longitude: null, fonte: 'cnefe', precisao: 'pino_aproximado', mapa: { provedor: 'osm', degradado: true, motivo_degradacao: null, atribuicao: '© OpenStreetMap contributors', mapa_url: null }, entrada_confirmada_em: null, entrada_confirmada_por: null, recuperacao: null } },
            { destination_id: 'd2', order_ids: ['o1'], endereco: { endereco: 'Rua B', latitude: -22.9, longitude: -47.0, fonte: 'google_maps', precisao: 'porta', mapa: { provedor: 'google', degradado: false, motivo_degradacao: null, atribuicao: 'Dados do mapa © Google', mapa_url: '/api/v1/expedicao-bff/cargas/c1/mapa' }, entrada_confirmada_em: '2026-12-31T12:00:00-03:00', entrada_confirmada_por: 'Motorista', recuperacao: null } },
        ] } };
        if (url.endsWith('/cargas/c1/timeline')) body = { data: [{ id: 'e1', rotulo: 'Pedido separado' }] };
        return { ok: true, status: 200, async json() { return body; } };
    };
    try {
        const r = await helper.buscarPedidoComplementos({ orderId: 'o1', cargaId: 'c1', ctx: { csrf_token: 'tok' } });
        assert.equal(r.pedido.numero, 'PC-1');
        assert.equal(r.endereco.endereco, 'Rua B');
        assert.equal(r.endereco.entrada_confirmada_por, 'Motorista');
        assert.equal(r.semCarga, false);
        assert.equal(r.timeline[0].rotulo, 'Pedido separado');
        assert.ok(calls.some((c) => c.url === '/api/v1/expedicao-bff/orders/o1/comercial-fiscal'));
    } finally {
        globalThis.fetch = originalFetch;
    }
});
