/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 UI — Configurações/Análises). */
// Testes de regressão da P4.2-09 no console: helper puro (contrato p4209-v1,
// same-origin, sem segredo), catálogo/dicionário fechado, estados e templates.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const consoleRoot = join(here, '..', '..');
const helperPath = join(consoleRoot, 'app', 'utils', 'nexus-p42-09.js');
const configJsPath = join(consoleRoot, 'app', 'components', 'nexus-p4209', 'configuracoes.js');
const configHbsPath = join(consoleRoot, 'app', 'components', 'nexus-p4209', 'configuracoes.hbs');
const analisesJsPath = join(consoleRoot, 'app', 'components', 'nexus-p4209', 'analises.js');
const analisesHbsPath = join(consoleRoot, 'app', 'components', 'nexus-p4209', 'analises.hbs');
const widgetsJsPath = join(consoleRoot, 'app', 'components', 'nexus-p4209', 'widgets-home.js');
const widgetsHbsPath = join(consoleRoot, 'app', 'components', 'nexus-p4209', 'widgets-home.hbs');
const homeHbsPath = join(consoleRoot, 'app', 'templates', 'console', 'home.hbs');
const scopePath = join(consoleRoot, 'app', 'instance-initializers', 'register-settings-scopes.js');
const serviceFlagsPath = join(consoleRoot, 'app', 'services', 'nexus-p4209-flags.js');
const routerMapPath = join(consoleRoot, 'router.map.js');
const routerPath = join(consoleRoot, 'app', 'router.js');

const helperSource = readFileSync(helperPath, 'utf8');
const configJs = readFileSync(configJsPath, 'utf8');
const configHbs = readFileSync(configHbsPath, 'utf8');
const analisesJs = readFileSync(analisesJsPath, 'utf8');
const analisesHbs = readFileSync(analisesHbsPath, 'utf8');
const widgetsJs = readFileSync(widgetsJsPath, 'utf8');
const widgetsHbs = readFileSync(widgetsHbsPath, 'utf8');
const homeHbs = readFileSync(homeHbsPath, 'utf8');
const scopeJs = readFileSync(scopePath, 'utf8');
const serviceFlagsJs = readFileSync(serviceFlagsPath, 'utf8');
const helper = await import(`data:text/javascript;base64,${Buffer.from(helperSource, 'utf8').toString('base64')}`);

function stubFetch(handler) {
    const original = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url, opts = {}) => {
        calls.push({ url, method: opts.method || 'GET', headers: opts.headers || {}, body: opts.body ?? null });
        return handler(url, opts, calls);
    };
    return { calls, restore: () => { globalThis.fetch = original; } };
}

function respostaJson(corpo, status = 200) {
    return { ok: status >= 200 && status < 300, status, async json() { return corpo; } };
}

test('caminhoSeguro só aceita caminho relativo same-origin e a base do BFF é única', () => {
    assert.equal(helper.caminhoSeguro('/api/v1/expedicao-bff/settings'), '/api/v1/expedicao-bff/settings');
    for (const ruim of ['//evil.example/x', 'https://evil.example/x', '/\\evil.example', '/ok\n', '/ok\\x', '', null, undefined]) {
        assert.equal(helper.caminhoSeguro(ruim), null, `deveria recusar ${JSON.stringify(ruim)}`);
    }
    assert.equal(helper.caminhoSeguro(helper.P4209_BFF_BASE), helper.P4209_BFF_BASE);
    assert.doesNotMatch(helper.P4209_BFF_BASE, /pendente/);
    assert.match(helper.P4209_BFF_BASE, /^\/api\/v1\/expedicao-bff$/);
    const ocorrencias = helperSource.match(/export const P4209_BFF_BASE = /g) ?? [];
    assert.equal(ocorrencias.length, 1);
});

test('catálogo de apresentação espelha as 10 categorias fechadas e o dicionário PT-BR', () => {
    assert.deepEqual(helper.CATEGORIAS_P4209.map((c) => c.chave), [
        'mapa',
        'notificacoes',
        'push',
        'routing',
        'dispatch',
        'orchestrator',
        'custom_fields',
        'retencao',
        'provedores',
        'expedicao',
    ]);
    assert.deepEqual(helper.CATEGORIAS_P4209.map((c) => c.rotulo), [
        'Mapa',
        'Notificações',
        'Notificações push',
        'Roteirização',
        'Despacho',
        'Orquestrador',
        'Campos personalizados',
        'Retenção de dados',
        'Provedores',
        'Parâmetros da Expedição',
    ]);
    const totalCampos = helper.CATEGORIAS_P4209.reduce((acc, c) => acc + c.campos.length, 0);
    assert.equal(totalCampos, 45);
    assert.equal(helper.rotuloCampo('mapa', 'tiles_url'), 'Endereço dos blocos do mapa (URL)');
    assert.equal(helper.rotuloCampo('mapa', 'distancia_max_km'), 'Distância máxima de busca (km)');
    assert.equal(helper.rotuloCampo('provedores', 'fcm_ativo'), 'Firebase Cloud Messaging (FCM)');
    assert.equal(helper.rotuloCampo('custom_fields', 'tipos_permitidos'), 'Tipos de campo permitidos');
    assert.equal(helper.metaCampo('mapa', 'distancia_max_km').ajuda, '1 a 2000 · padrão 500');
    assert.match(helper.metaCampo('custom_fields', 'pii_permitida').ajuda, /base legal e política de privacidade/);
    assert.equal(helper.rotuloOpcao('mapa', 'provedor', 'openstreetmap'), 'OpenStreetMap');
    assert.equal(helper.rotuloOpcao('mapa', 'provedor', 'openfreemap'), 'OpenFreeMap');
    assert.equal(helper.rotuloOpcao('mapa', 'provedor', 'google'), 'Google Maps');
    assert.equal(helper.rotuloOpcao('mapa', 'provedor', 'interno'), 'Interno (serviço próprio)');
    assert.equal(helper.rotuloOpcao('mapa', 'provedor', 'desconhecido'), 'Outro');
    assert.equal(helper.rotuloOpcao('push', 'provedor', 'fcm'), 'Firebase Cloud Messaging (FCM)');
    assert.equal(helper.rotuloOpcao('push', 'provedor', 'apns'), 'Apple Push Notification service (APNs)');
    assert.equal(helper.rotuloOpcao('expedicao', 'tipo_transporte_padrao', 'caminhao'), 'Caminhão');
    assert.equal(helper.rotuloOpcao('notificacoes', 'eventos', 'entrega_concluida'), 'Entrega concluída');
    assert.equal(helper.rotuloOpcao('notificacoes', 'eventos', 'tentativa_falha'), 'Falha na tentativa de entrega');
    assert.equal(helper.rotuloOpcao('custom_fields', 'tipos_permitidos', 'selecao'), 'Seleção');
    assert.equal(helper.rotuloOpcao('custom_fields', 'tipos_permitidos', 'booleano'), 'Sim/Não');

    const flagsEsperadas = {
        p4_2_02_manutencao: ['Manutenção e inspeções', 'Ordens de serviço, inspeções e checklist de veículos.'],
        p4_2_03_combustivel: ['Combustível e despesas', 'Abastecimentos e despesas da frota.'],
        p4_2_04_turnos: ['Turnos e horas', 'Escalas, turnos e horas trabalhadas.'],
        p4_2_05_financeiro: ['Financeiro e caixa', 'Lançamentos financeiros e fechamento de caixa.'],
        p4_2_06_tarifas: ['Tarifas, cotações e cercas virtuais', 'Tabelas de tarifa, cotações e cercas geográficas.'],
        p4_2_07_chat: ['Conversa', 'Mensagens entre a operação e os motoristas.'],
        p4_2_08_rastreio: ['Rastreio e portal', 'Acompanhamento de cargas e página pública de rastreio.'],
        p4_2_09_relatorios_settings: ['Relatórios sob demanda', 'Libera as telas de Análises e Relatórios desta organização. Não altera as demais configurações.'],
        p4_2_10_telemetria: ['Telemetria', 'Posições e eventos enviados por dispositivos.'],
        p4_2_11_adjacentes: ['Recursos adjacentes', 'Integrações e recursos complementares.'],
    };
    for (const [flag, [rotulo, descricao]] of Object.entries(flagsEsperadas)) {
        assert.equal(helper.rotuloFlag(flag), rotulo);
        assert.equal(helper.descricaoFlag(flag), descricao);
    }
    assert.equal(helper.rotuloFlag('p4_desconhecida'), 'Módulo não nomeado');
    assert.equal(helper.rotuloCategoria('desconhecida'), 'Outro');
    const rotulosVisiveis = [
        ...helper.CATEGORIAS_P4209.map((c) => c.rotulo),
        ...helper.CATEGORIAS_P4209.flatMap((c) => c.campos.map((campo) => `${campo.rotulo} ${campo.ajuda ?? ''}`)),
        ...Object.keys(flagsEsperadas).flatMap((flag) => [helper.rotuloFlag(flag), helper.descricaoFlag(flag)]),
        ...Object.values(helper.FLAGS_P4209).flatMap((f) => [f.rotulo, f.descricao]),
    ].join('\n');
    assert.doesNotMatch(rotulosVisiveis, /P4\.2-0[0-9]|via secret|Retenção \(L5\)|DVIR|geofences|quotes|p4_2_/);
});

test('dicionário dos relatórios: cada chave aprovada → rótulo exato; desconhecidas → Outro', () => {
    const pedido = {
        created: 'Criado', ready: 'Pronto', dispatched: 'Despachado', started: 'Iniciado', completed: 'Concluído',
        canceled: 'Cancelado', cancelled: 'Cancelado', failed: 'Falhou', attempt_failed: 'Tentativa de entrega falhou',
        returning: 'Retornando ao depósito', returned: 'Devolvido ao depósito', sem_status: 'Sem status',
    };
    const tentativa = {
        awaiting_dispatch: 'Aguardando despacho', waiting: 'Aguardando despacho', applied: 'Aplicada',
        returned: 'De volta ao depósito', sem_status: 'Sem status',
    };
    const motivo = {
        not_home: 'Destinatário ausente', refused: 'Recusado', damaged: 'Danificado', wrong_address: 'Endereço errado',
        no_access: 'Sem acesso', unsafe: 'Local inseguro', other: 'Outro', sem_motivo: 'Sem motivo informado',
    };
    const resultado = {
        try_later: 'Tente novamente mais tarde', neighbour: 'Vizinho', safe_place: 'Lugar seguro', depot: 'De volta ao depósito',
        reschedule: 'Reprogramar', none: 'Esperando', rescheduled: 'Reprogramado', sem_resultado: 'Sem resultado informado',
    };
    for (const [tipo, mapa] of Object.entries({ pedido, tentativa, motivo, resultado })) {
        for (const [chave, rotulo] of Object.entries(mapa)) {
            assert.equal(helper.rotuloStatusRelatorio(chave, tipo), rotulo, `${tipo}.${chave}`);
        }
        for (const desconhecida of ['status_customizado', 'xyz', 'p4_teste']) {
            assert.equal(helper.rotuloStatusRelatorio(desconhecida, tipo), 'Outro');
        }
    }
    const mapa = { completed: 2, status_customizado: 1, sem_status: 4, attempt_failed: 3, xyz: 5 };
    const entradas = helper.entradasMapa(mapa, 'pedido');
    assert.deepEqual(entradas.map((e) => [e.rotulo, e.total]), [
        ['Concluído', 2],
        ['Outro', 1],
        ['Sem status', 4],
        ['Tentativa de entrega falhou', 3],
        ['Outro', 5],
    ]);
    for (const e of entradas) {
        assert.doesNotMatch(e.rotulo, /[_.-]|^sem_/);
        assert.notEqual(e.rotulo, e.chave);
    }
});

test('erros do contrato viram mensagens PT-BR sem código/inglês cru na tela', () => {
    assert.match(helper.mensagemErro(401, 'unauthorized', null, null), /sessão expirou/);
    assert.match(helper.mensagemErroConfig(403, 'sem_organizacao', 'Company context is required.', null), /não tem permissão para alterar configurações/);
    assert.match(helper.mensagemErroFlag(403, 'forbidden_role', 'Forbidden', null), /não tem permissão para alterar módulos/);
    assert.match(helper.mensagemErroRelatorio(403, 'forbidden_role', 'Forbidden', null), /não tem permissão para ver este relatório/);
    assert.equal(helper.mensagemErroConfig(404, 'not_found', null, null), 'Configurações não encontradas.');
    assert.equal(helper.mensagemErroFlag(404, 'flag_desconhecida', null, null), 'Módulo não encontrado.');
    assert.equal(helper.mensagemErroFlag(409, 'state_conflict', null, null), 'O módulo mudou enquanto você editava. Recarregue a lista.');
    assert.equal(helper.mensagemErroConfig(409, 'state_conflict', null, null), 'As configurações mudaram enquanto você editava. Recarregue antes de tentar novamente.');
    assert.match(helper.mensagemErroRelatorio(429, 'rate_limited', null, null), /Muitas tentativas/);
    assert.equal(helper.mensagemErro(422, 'periodo_muito_longo', 'O período máximo é de 92 dias.', null), 'O período máximo é de 92 dias.');
    assert.equal(helper.mensagemErro(422, 'periodo_invalido', 'A data inicial não pode ser posterior à final.', null), 'A data inicial não pode ser posterior à final.');
    assert.equal(helper.mensagemErroConfig(422, 'configuracao_invalida', 'Configuração inválida.', { tiles_url: 'x' }), 'Não foi possível salvar. Corrija os campos destacados.');
    assert.equal(helper.mensagemErroConfig(422, 'chave_secreta_proibida', 'Configuração inválida.', { token: 'x' }), 'Segredos não são aceitos nas configurações. Configure-os no ambiente do servidor.');
    assert.match(helper.mensagemErro(503, 'unavailable', null, null), /Tente novamente/);
    assert.equal(helper.mensagemErro(403, 'x', 'Company context is required.', null).includes('Company'), false);
});

test('422 por campo traduz a mensagem do servidor pelo tipo do campo do catálogo', () => {
    const erros = helper.traduzirErrosCampos('mapa', {
        tiles_url: 'URL não pode conter token/chave/assinatura/segredo na query.',
        distancia_max_km: 'Fora do intervalo permitido (1..2000).',
        provedor: 'Valor fora das opções permitidas: openstreetmap, openfreemap.',
        campo_novo: 'x',
    });
    assert.equal(erros.tiles_url, 'A URL não pode conter usuário, senha nem token.');
    assert.equal(erros.distancia_max_km, 'Informe um número entre 1 e 2000.');
    assert.equal(erros.provedor, 'Escolha uma das opções disponíveis.');
    assert.equal(erros.campo_novo, 'Valor inválido para este campo.');
    assert.equal(helper.mensagemErroCampo('mapa', 'tiles_url', 'URL inválida (use http/https com host).'), 'Informe uma URL http/https válida.');
    assert.equal(helper.mensagemErroCampo('mapa', 'tiles_url', 'URL não pode conter usuário/senha embutidos (user:pass@host).'), 'A URL não pode conter usuário, senha nem token.');
    assert.equal(helper.mensagemErroCampo('push', 'silencio_inicio', 'Horário inválido (use HH:MM, 00:00..23:59).'), 'Informe o horário no formato HH:MM.');
    assert.equal(helper.mensagemErroCampo('expedicao', 'fuso_horario', 'Fuso horário IANA inválido.'), 'Informe um fuso horário IANA válido (ex.: America/Sao_Paulo).');
    assert.equal(helper.mensagemErroCampo('custom_fields', 'pii_permitida', 'Deve ser booleano (true/false).'), 'Informe Sim ou Não.');
    assert.match(configJs, /traduzirErrosCampos\(this\.categoriaAtiva, e\.erros\)/);
    assert.doesNotMatch(configJs, /Company context is required/);
});

test('normalizadores preservam o envelope do servidor (settings, flags, auditoria)', () => {
    const settings = helper.normalizarSettings({
        versao: 'p4209-v1',
        categorias: {
            mapa: { categoria: 'mapa', rotulo: 'Mapa', valores: { provedor: 'openstreetmap', distancia_max_km: 500 }, sobrescritos: ['distancia_max_km'] },
            provedores: { categoria: 'provedores', rotulo: 'Provedores (via secret)', valores: { google_maps_ativo: false }, sobrescritos: [], provedores: [{ chave: 'google_maps', campo: 'google_maps_ativo', ativo: false, segredo_configurado: true }] },
        },
    });
    assert.equal(settings.versao, 'p4209-v1');
    assert.equal(settings.categorias.mapa.sobrescritos[0], 'distancia_max_km');
    assert.equal(settings.categorias.provedores.provedores[0].segredo_configurado, true);
    assert.equal(JSON.stringify(settings).includes('segredo-sintetico'), false);
    const flags = helper.normalizarFlags([{ flag: 'p4_2_09_relatorios_settings', rotulo: 'P4.2-09 Relatórios / settings', habilitada: false, padrao: false, atualizada_em: null }]);
    assert.equal(flags.length, 1);
    assert.equal(flags[0].habilitada, false);
    assert.equal(flags[0].rotulo, 'P4.2-09 Relatórios / settings');
    const aud = helper.normalizarAuditoria([
        { id: 'a1', acao: 'configuracao.atualizada', recurso: 'mapa', ator_tipo: 'usuario', ator_uuid: 'u1', antes: { distancia_max_km: 500 }, depois: { distancia_max_km: 300 }, criado_em: '2026-12-31T22:00:00-03:00' },
    ], { total: 1 });
    assert.equal(aud.total, 1);
    assert.equal(aud.itens[0].recurso, 'mapa');
    assert.equal(helper.rotuloAcaoAuditoria('configuracao.atualizada'), 'Configuração atualizada');
    assert.equal(helper.rotuloAcaoAuditoria('flag.atualizada'), 'Módulo atualizado');
    assert.equal(helper.rotuloAtorAuditoria('api_key'), 'Chave de API da organização');
    assert.equal(helper.rotuloAtorAuditoria('usuario'), 'Usuário');
    assert.equal(helper.rotuloRecursoAuditoria('mapa'), 'Mapa');
    assert.equal(helper.rotuloRecursoAuditoria('retencao'), 'Retenção de dados');
    assert.equal(helper.rotuloRecursoAuditoria('p4_2_09_relatorios_settings'), 'Relatórios sob demanda');
    assert.equal(helper.formatarValorConfiguracao('mapa', 'exibir_precisao', true), 'Sim');
    assert.equal(helper.formatarValorConfiguracao('mapa', 'exibir_precisao', ''), 'vazio');
    assert.equal(helper.formatarValorConfiguracao('mapa', 'provedor', 'openfreemap'), 'OpenFreeMap');
    assert.equal(helper.formatarValorConfiguracao('notificacoes', 'eventos', ['pedido_publicado', 'atraso']), 'Pedido publicado, Atraso');
    assert.equal(helper.formatarDataCurta('2026-12-31'), '31/12/2026');
    assert.match(helper.formatarDataHoraP4209('2026-12-31T22:00:00-03:00'), /^31\/12\/2026 22:00 \(UTC−03:00\)$/);
    assert.match(helper.formatarDataHoraP4209('2026-12-31T22:00:00Z'), /^31\/12\/2026 22:00 \(UTC\)$/);
});

test('dados sensíveis: nada de segredo, storage, console ou marca proibida no código P4.2-09', () => {
    for (const fonte of [helperSource, configJs, configHbs, analisesJs, analisesHbs, widgetsJs, widgetsHbs, serviceFlagsJs]) {
        assert.doesNotMatch(fonte, /console\.log\(/);
        assert.doesNotMatch(fonte, /localStorage|sessionStorage/);
        assert.doesNotMatch(fonte, /AIza[0-9A-Za-z_-]{10,}/);
        assert.doesNotMatch(fonte, /EXPEDICAO_P4209_[A-Z_]+_SECRET/);
        assert.doesNotMatch(fonte, /\.innerHTML\s*=/);
        assert.doesNotMatch(fonte, /eval\(/);
    }
    assert.match(helperSource, /export const P4209_BFF_BASE = /);
    assert.doesNotMatch(configHbs, /value=\{\{.*segredo/);
    assert.match(helperSource, /segredo_configurado/);
    assert.doesNotMatch(configHbs, /p4209-v1|Contrato|Flags de módulo|flag\?/);
    assert.doesNotMatch(analisesHbs.replace(/\{\{!.*?\}\}/gs, ''), /p4209-v1|P4\.2-|LinkTo|Abrir Configurações/);
});

test('API: settings, flags e auditoria pelo base único, same-origin, CSRF e Idempotency-Key', async () => {
    const ctx = { csrf_token: 'tok' };
    const stub = stubFetch((url, opts) => {
        if (url.endsWith('/settings')) return respostaJson({ data: { versao: 'p4209-v1', categorias: { mapa: { categoria: 'mapa', rotulo: 'Mapa', valores: { provedor: 'openstreetmap' }, sobrescritos: [] } } } });
        if (url.endsWith('/settings/mapa') && opts.method === 'PUT') return respostaJson({ data: { categoria: 'mapa', rotulo: 'Mapa', valores: { provedor: 'google' }, sobrescritos: ['provedor'] }, meta: { alteracoes: { provedor: { antes: 'openstreetmap', depois: 'google' } }, alterado: true } });
        if (url.endsWith('/flags') && (!opts.method || opts.method === 'GET')) return respostaJson({ data: [{ flag: 'p4_2_09_relatorios_settings', rotulo: 'P4.2-09 Relatórios / settings', habilitada: false, padrao: false, atualizada_em: null }], meta: { versao: 'p4209-v1' } });
        if (url.endsWith('/flags/p4_2_09_relatorios_settings')) return respostaJson({ data: { flag: 'p4_2_09_relatorios_settings', rotulo: 'P4.2-09 Relatórios / settings', habilitada: true, padrao: false, atualizada_em: '2026-12-31T22:00:00Z', alterada: true } });
        if (url.includes('/settings/auditoria')) return respostaJson({ data: [{ id: 'a1', acao: 'flag.atualizada', recurso: 'p4_2_09_relatorios_settings', ator_tipo: 'api_key', antes: { habilitada: false }, depois: { habilitada: true }, criado_em: '2026-12-31T22:00:00Z' }], meta: { total: 1 } });
        return respostaJson({ error: 'não esperado', codigo: 'erro' }, 500);
    });
    try {
        const settings = await helper.carregarSettings(ctx);
        assert.equal(settings.versao, 'p4209-v1');
        assert.equal(stub.calls[0].url, `${helper.P4209_BFF_BASE}/settings`);
        assert.ok(stub.calls[0].url.startsWith('/'));
        const salvo = await helper.salvarCategoria('mapa', { provedor: 'google' }, ctx);
        const putConfig = stub.calls.find((c) => c.method === 'PUT' && c.url.endsWith('/settings/mapa'));
        assert.ok(putConfig);
        assert.equal(putConfig.headers['Content-Type'], 'application/json');
        assert.equal(putConfig.headers['X-CSRF-Token'], 'tok');
        assert.ok(/^[A-Za-z0-9._:-]{8,200}$/.test(putConfig.headers['Idempotency-Key']));
        assert.equal(putConfig.body, JSON.stringify({ provedor: 'google' }));
        assert.equal(salvo.meta.alterado, true);
        assert.deepEqual(salvo.meta.alteracoes.provedor, { antes: 'openstreetmap', depois: 'google' });
        const flags = await helper.carregarFlags(ctx);
        assert.equal(flags.itens[0].habilitada, false);
        const flag = await helper.salvarFlag('p4_2_09_relatorios_settings', true, ctx);
        const putFlag = stub.calls.find((c) => c.method === 'PUT' && c.url.endsWith('/flags/p4_2_09_relatorios_settings'));
        assert.equal(putFlag.body, JSON.stringify({ habilitada: true }));
        assert.equal(flag.habilitada, true);
        assert.equal(flag.alterada, true);
        const aud = await helper.carregarAuditoria(50, ctx);
        assert.ok(stub.calls.some((c) => c.url === `${helper.P4209_BFF_BASE}/settings/auditoria?limite=50`));
        assert.equal(aud.total, 1);
        await helper.carregarAuditoria(999, ctx);
        assert.ok(stub.calls.some((c) => c.url.endsWith('/settings/auditoria?limite=200')));
        await helper.carregarAuditoria(0, ctx);
        assert.ok(stub.calls.some((c) => c.url.endsWith('/settings/auditoria?limite=1')));
    } finally {
        stub.restore();
    }
});

test('API: 422 por campo preserva o mapa de erros do servidor', async () => {
    const stub = stubFetch(() => respostaJson({ error: 'Configuração inválida.', codigo: 'configuracao_invalida', erros: { tiles_url: 'URL não pode conter token/chave/assinatura/segredo na query.' } }, 422));
    try {
        await assert.rejects(
            () => helper.salvarCategoria('mapa', { tiles_url: 'https://tiles.example/{z}/{x}/{y}.png?token=abc' }, { csrf_token: 'tok' }),
            (erro) => {
                assert.equal(erro.status, 422);
                assert.equal(erro.code, 'configuracao_invalida');
                assert.equal(erro.message, 'Não foi possível salvar. Corrija os campos destacados.');
                assert.match(erro.erros.tiles_url, /token\/chave\/assinatura\/segredo/);
                return true;
            }
        );
    } finally {
        stub.restore();
    }
});

test('API: envelope de erro {error: string, codigo, erros} preserva status, código e mensagem do servidor', async () => {
    const stub = stubFetch(() => respostaJson({ error: 'A data inicial não pode ser posterior à final.', codigo: 'periodo_invalido', erros: { de: 'posterior a ate' } }, 422));
    try {
        const bloco = await helper.recarregarBlocoRelatorio('resumo', { de: '2026-12-31', ate: '2026-12-01', ctx: null });
        assert.equal(bloco.estado, 'erro');
        assert.equal(bloco.erro.status, 422);
        assert.equal(bloco.erro.code, 'periodo_invalido');
        assert.equal(bloco.erro.message, 'A data inicial não pode ser posterior à final.');
        assert.deepEqual(bloco.erro.erros, { de: 'posterior a ate' });
    } finally {
        stub.restore();
    }
});

test('API: relatórios têm estados independentes e 404 modulo_desativado vira estado explicativo', async () => {
    let modo = 'parcial';
    const stub = stubFetch((url) => {
        if (modo === 'desativado') return respostaJson({ error: 'Módulo de relatórios desativado para a organização.', codigo: 'modulo_desativado' }, 404);
        if (url.includes('/relatorios/resumo')) return respostaJson({ data: { periodo: { de: '2026-12-24', ate: '2026-12-31' }, pedidos: { total: 3, por_status: { completed: 2, dispatched: 1 } }, tentativas_entrega: { total: 1, por_status: { failed: 1 }, por_motivo: { sem_motivo: 1 }, por_resultado: { failed: 1 } }, gerado_em: '2026-12-31T22:00:00Z' } });
        if (url.includes('/relatorios/tentativas-entrega')) return respostaJson({ error: 'Serviço de relatórios indisponível.', codigo: 'indisponivel' }, 503);
        return respostaJson({ data: { periodo: { de: '2026-12-24', ate: '2026-12-31' }, widgets: { pedidos_no_periodo: 3, pedidos_em_aberto: 1, pedidos_por_status: { completed: 2, dispatched: 1 }, tentativas_no_periodo: 1, tentativas_por_status: { failed: 1 }, tentativas_por_resultado: { failed: 1 } }, gerado_em: '2026-12-31T22:00:00Z' } });
    });
    try {
        const res = await helper.carregarRelatorios({ de: '', ate: '', ctx: null });
        assert.equal(res.resumo.estado, 'ok');
        assert.equal(res.resumo.dados.pedidos.total, 3);
        assert.equal(res.tentativas.estado, 'erro');
        assert.equal(res.tentativas.erro.status, 503);
        assert.equal(res.tentativas.erro.message, 'Não foi possível falar com o servidor agora. Tente novamente em instantes.');
        assert.equal(res.widgets.estado, 'ok');
        assert.ok(stub.calls.some((c) => c.url === `${helper.P4209_BFF_BASE}/relatorios/resumo`));
        assert.ok(stub.calls.some((c) => c.url === `${helper.P4209_BFF_BASE}/relatorios/tentativas-entrega`));
        assert.ok(stub.calls.some((c) => c.url === `${helper.P4209_BFF_BASE}/relatorios/widgets-home`));
        const estrito = await helper.carregarRelatorios({ de: '', ate: '', ctx: null, incluirWidgets: false });
        assert.equal(estrito.widgets, null);
        assert.ok(stub.calls.some((c) => c.url.endsWith('/relatorios/widgets-home')));
        modo = 'desativado';
        const des = await helper.carregarRelatorios({ de: '2026-12-01', ate: '2026-12-31', ctx: null });
        assert.equal(des.resumo.estado, 'desativado');
        assert.equal(des.tentativas.estado, 'desativado');
        assert.equal(des.widgets.estado, 'desativado');
        assert.ok(stub.calls.some((c) => c.url.endsWith('/relatorios/resumo?de=2026-12-01&ate=2026-12-31')));
        assert.equal(helper.montarQueryPeriodo('', ''), '');
        assert.equal(helper.montarQueryPeriodo('2026-12-01', ''), '?de=2026-12-01');
        assert.equal(helper.validarPeriodoFormulario('2026-12-01', ''), 'Informe as duas datas ou deixe em branco para usar os últimos 7 dias.');
        assert.equal(helper.validarPeriodoFormulario('', ''), null);
        assert.equal(helper.validarPeriodoFormulario('2026-12-01', '2026-12-31'), null);
    } finally {
        stub.restore();
    }
});

test('formulário de configurações: contrato do adendo, 422 por campo, provedores sem segredo e textos exatos', () => {
    assert.match(configJs, /this\.podeGerir/);
    assert.match(configJs, /valoresDiferentes\(dados\?\.valores, rascunho\)/);
    assert.match(configJs, /normalizarValorParaEnvio/);
    assert.match(configJs, /this\.errosCampo = traduzirErrosCampos\(this\.categoriaAtiva, e\.erros\);/);
    assert.match(configJs, /this\.focarPrimeiroInvalido\(\)/);
    assert.match(configJs, /sucesso = 'Configurações salvas\.'/);
    assert.match(configJs, /sucesso = 'Nenhuma alteração para salvar\.'/);
    assert.match(configJs, /this\.sucessoDetalhes = this\.descreverAlteracoes\(res\.meta\.alteracoes\)/);
    assert.match(configHbs, /disabled=\{\{or this\.semAlteracoes this\.salvando\}\}/);
    assert.match(configHbs, /\{\{#if this\.podeGerir\}\}[\s\S]*data-test-p42-salvar/);
    assert.match(configHbs, /data-test-p42-erro-salvar/);
    assert.match(configHbs, /data-test-p42-recarregar/);
    assert.match(configHbs, /aria-invalid=\{\{if campo\.invalido "true" "false"\}\}/);
    assert.match(configHbs, /Segredo configurado no servidor/);
    assert.match(configHbs, /Segredo não configurado no servidor/);
    assert.match(configHbs, /Os segredos são configurados no ambiente do servidor e nunca aparecem nesta tela\./);
    assert.match(configHbs, /O segredo deste provedor não está configurado no servidor\. Esta opção não configura o segredo, peça ao administrador para configurá-lo no ambiente\./);
    assert.match(configHbs, /data-test-p42-nota-retencao/);
    assert.match(configHbs, /Alterar estes valores não apaga nem expurga dados automaticamente\./);
    assert.match(configJs, /Você tem acesso de leitura\. Só um gestor pode alterar as configurações\./);
    assert.match(configHbs, /this\.motivoSomenteLeitura/);
    assert.match(configJs, /Personalizado/);
    assert.match(configJs, /'Padrão'/);
    assert.match(configHbs, /campo\.badge/);
    assert.match(configHbs, /data-test-p42-categoria-select/);
    assert.match(configHbs, /role="switch"/);
    assert.match(configHbs, /Ações recentes|Alterações recentes/);
    assert.match(configHbs, /Quantidade de registros \(1 a 200\)/);
    assert.match(configHbs, /<form class="nexus-p42-audit-form" novalidate/);
    assert.match(configHbs, /Registro somente leitura: as alterações são registradas em sequência e não podem ser editadas nem excluídas\./);
    assert.doesNotMatch(configHbs.replace(/\{\{!.*?\}\}/gs, ''), /append-only/);
    assert.match(configHbs, /aria-controls=\{\{if \(eq this\.aba "flags"\) "nexus-p42-painel-flags"\}\}/);
    assert.match(configHbs, /data-test-p42-voltar-config[^>]*>Recarregar</);
    assert.match(configHbs, /Nenhuma alteração registrada ainda\./);
    assert.match(configHbs, /data-settings-ignore/);
    assert.match(configHbs, /\{\{on "input" this\.silenciarRascunhoGlobal\}\}/);
    assert.match(configJs, /silenciarRascunhoGlobal\(event\)/);
    assert.match(configJs, /LIMITE_AUDITORIA_MAX/);
    assert.match(configJs, /LIMITE_AUDITORIA_MIN/);
    assert.match(configJs, /descartarAlteracoes/);
    assert.match(configHbs, /Descartar alterações não salvas\?/);
    assert.match(configHbs, /data-test-p42-dialogo-descartar/);
});

test('diálogo de módulo: título/corpo por módulo, foco seguro, erro inline e 409 com Recarregar', () => {
    assert.match(configJs, /tituloDialogoFlag/);
    assert.match(configJs, /return `\$\{this\.acaoDialogoFlag\} \$\{this\.flagPendenteRotulo\}\?`;/);
    assert.match(configJs, /O módulo passa a ficar disponível para esta organização\. A ativação fica registrada na auditoria\./);
    assert.match(configJs, /As telas do módulo deixam de ficar disponíveis para a organização\. A desativação fica registrada na auditoria\./);
    assert.match(configJs, /As telas de Análises e Relatórios sob demanda desta organização passam a ficar disponíveis\. As demais configurações não são alteradas\. A ativação fica registrada na auditoria\./);
    assert.match(configJs, /As telas de Análises e Relatórios sob demanda deixam de ficar disponíveis para a organização\. As demais configurações não são alteradas\. A desativação fica registrada na auditoria\./);
    assert.doesNotMatch(configJs, /desliga.*Configura/);
    assert.match(configJs, /Ativar módulo/);
    assert.match(configJs, /Desativar módulo/);
    assert.match(configJs, /Ativando…/);
    assert.match(configJs, /Desativando…/);
    assert.match(configJs, /Módulo ativado\./);
    assert.match(configJs, /Módulo desativado\./);
    assert.match(configJs, /recarregarFlagsConflito/);
    assert.match(configHbs, /aria-describedby="nexus-p42-flag-desc"/);
    assert.match(configHbs, /id="nexus-p42-flag-desc"/);
    assert.match(configHbs, /data-test-p42-flag-cancelar/);
    assert.match(configHbs, /data-test-p42-flag-recarregar/);
    assert.match(configHbs, /disabled=\{\{this\.flagBusy\}\}/);
    assert.match(configJs, /focarPrimeiroNoModal\('\[data-test-p42-flag-cancelar\]'\)/);
    assert.match(configJs, /data-test-p42-flag-toggle/);
});

test('análises: filtro, estados, S-12 sem CTA, dicionário por tipo e sem widgets/motivo', () => {
    assert.match(analisesHbs, /<h2 class="nexus-p42-title">Análises<\/h2>/);
    assert.doesNotMatch(analisesHbs, /<h1[\s>]/);
    assert.doesNotMatch(configHbs, /<h1[\s>]/);
    assert.doesNotMatch(widgetsHbs, /<h1[\s>]/);
    assert.match(analisesHbs, /Resumo/);
    assert.match(analisesHbs, /Tentativas de entrega/);
    assert.match(analisesHbs, /Este recurso não está ativado para esta organização/);
    assert.match(analisesHbs, /Fale com o administrador da sua organização para ativar este recurso\./);
    assert.match(analisesHbs, /data-test-p42-modulo-desativado/);
    assert.doesNotMatch(analisesHbs, /LinkTo|Abrir Configurações|data-test-p42-ir-configuracoes/);
    assert.match(analisesHbs, /Nenhum pedido no período\./);
    assert.match(analisesHbs, /Nenhuma tentativa de entrega no período\./);
    assert.match(analisesHbs, /data-test-p42-erro-periodo/);
    assert.match(analisesHbs, /Aplicar período/);
    assert.match(analisesHbs, /Últimos 7 dias/);
    assert.match(analisesHbs, /Calculado em/);
    assert.match(analisesHbs, /Pedidos por status/);
    assert.match(analisesHbs, /Tentativas por status/);
    assert.match(analisesHbs, /Tentativas por motivo/);
    assert.match(analisesHbs, /Tentativas por resultado/);
    assert.doesNotMatch(analisesHbs, /data-test-p42-relatorio="widgets"|Indicadores da página inicial|Visão geral/);
    assert.match(analisesJs, /incluirWidgets: false/);
    assert.match(analisesHbs, /data-settings-ignore[^>]*\{\{on "input" this\.silenciarRascunhoGlobal\}\}/);
    assert.match(analisesJs, /silenciarRascunhoGlobal\(event\)/);
    assert.match(analisesJs, /this\.moduloDesativado = true/);
    assert.match(analisesJs, /this\.blocos = \{\s*resumo: BLOCO_INICIAL\(\),\s*tentativas: BLOCO_INICIAL\(\),\s*\};/);
    assert.match(analisesJs, /comTotais\(this\.resumoDados\?\.pedidos\?\.por_status, 'pedido'\)/);
    assert.match(analisesJs, /comTotais\(this\.resumoDados\?\.tentativas_entrega\?\.por_status, 'tentativa'\)/);
    assert.match(analisesJs, /comTotais\(this\.resumoDados\?\.tentativas_entrega\?\.por_motivo, 'motivo'\)/);
    assert.match(analisesJs, /comTotais\(this\.resumoDados\?\.tentativas_entrega\?\.por_resultado, 'resultado'\)/);
    assert.match(analisesJs, /comTotais\(this\.tentativasDados\?\.por_status, 'tentativa'\)/);
    assert.match(analisesJs, /comTotais\(this\.tentativasDados\?\.por_motivo, 'motivo'\)/);
    assert.match(analisesJs, /comTotais\(this\.tentativasDados\?\.por_resultado, 'resultado'\)/);
    assert.match(analisesJs, /validarPeriodoFormulario\(this\.de, this\.ate\)/);
});

test('widgets-home na Início: some quando desligado, sem bloco por motivo e estados próprios', () => {
    assert.match(homeHbs, /<NexusP4209::WidgetsHome \/>/);
    assert.match(widgetsHbs, /\{\{#unless \(eq this\.estado "ausente"\)\}\}/);
    assert.match(widgetsHbs, /Nenhum bloco|data-test-p42-widgets-home/);
    assert.match(widgetsHbs, /Não foi possível carregar os indicadores\./);
    assert.match(widgetsHbs, /Tentar novamente/);
    assert.match(widgetsJs, /Pedidos no período/);
    assert.match(widgetsJs, /Pedidos em aberto/);
    assert.match(widgetsJs, /Tentativas no período/);
    assert.match(widgetsHbs, /Tentativas por status/);
    assert.match(widgetsHbs, /Tentativas por resultado/);
    assert.doesNotMatch(widgetsHbs, /Tentativas por motivo|tentativas_por_motivo/);
    assert.match(widgetsJs, /widgets-home/);
    assert.match(widgetsJs, /'pedido'/);
    assert.match(widgetsJs, /'tentativa'/);
    assert.match(widgetsJs, /'resultado'/);
    assert.doesNotMatch(widgetsJs, /tentativas_por_motivo/);
    assert.doesNotMatch(widgetsHbs, /style=/);
});

test('rotas e rail de Configurações incluem Expedição e Análises sem menu paralelo', () => {
    const routerMap = readFileSync(routerMapPath, 'utf8');
    const router = readFileSync(routerPath, 'utf8');
    for (const fonte of [routerMap, router]) {
        assert.match(fonte, /this\.route\('expedicao'\);\s+this\.route\('analises'\);/);
    }
    assert.match(scopeJs, /id: 'expedicao', title: 'Expedição', route: 'console\.settings\.expedicao'/);
    assert.match(scopeJs, /flagsService\.garantirCarregamento\?\.\(\)/);
    assert.match(scopeJs, /if \(flagsService\.relatoriosAtivo\) \{\s*pages\.push\(\{ id: 'analises', title: 'Análises', route: 'console\.settings\.analises'/);
    assert.doesNotMatch(scopeJs, /\n\s*\{ id: 'analises', title: 'Análises', route: 'console\.settings\.analises', icon: 'chart-column' \},\n\s*\.\.\.registryPages/);
    assert.match(serviceFlagsJs, /relatoriosAtivo = false/);
    assert.match(serviceFlagsJs, /P4209_BFF_BASE\}\/flags/);
    assert.match(serviceFlagsJs, /atualizarFlag\(flag, habilitada\)/);
    assert.match(serviceFlagsJs, /sincronizar\(lista\)/);
    const expHbs = readFileSync(join(consoleRoot, 'app', 'templates', 'console', 'settings', 'expedicao.hbs'), 'utf8');
    const anaHbs = readFileSync(join(consoleRoot, 'app', 'templates', 'console', 'settings', 'analises.hbs'), 'utf8');
    assert.match(expHbs, /<NexusP4209::Configuracoes \/>/);
    assert.match(anaHbs, /<NexusP4209::Analises \/>/);
});

test('textos visíveis não exibem slug/código cru nem PII', () => {
    const visiveis = [
        ...helper.CATEGORIAS_P4209.flatMap((c) => [c.rotulo, c.descricao, ...c.campos.flatMap((campo) => [campo.rotulo, campo.ajuda ?? '', campo.placeholder ?? ''])]),
        ...Object.values(helper.FLAGS_P4209).flatMap((f) => [f.rotulo, f.descricao]),
        ...Object.values(helper.rotuloStatusRelatorio ? { a: helper.rotuloStatusRelatorio('x', 'pedido') } : {}),
    ].join('\n');
    for (const chave of ['P4.2-', 'via secret', 'Retenção (L5)', 'DVIR', 'geofences', 'quotes', 'p4209-v1', 'p4_2_']) {
        assert.equal(visiveis.includes(chave), false, `catálogo não deve conter ${chave}`);
    }
    for (const hbs of [configHbs, analisesHbs, widgetsHbs]) {
        const semComentarios = hbs.replace(/\{\{!.*?\}\}/gs, '').replace(/<!--[\s\S]*?-->/g, '');
        assert.doesNotMatch(semComentarios, /p4209-v1|P4\.2-|via secret|DVIR|p4_2_/);
    }
    for (const termo of ['nome', 'telefone', 'endereco', 'order_id', 'driver_uuid']) {
        assert.doesNotMatch(`${analisesHbs}\n${analisesJs}\n${widgetsHbs}`, new RegExp(`data-test-p42-[a-z-]*${termo}`));
    }
    assert.doesNotMatch(configHbs, /ator_uuid|item\.id\}\}/);
});
