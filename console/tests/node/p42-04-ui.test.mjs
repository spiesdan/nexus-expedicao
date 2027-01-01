/* Modificado/adicionado pela Expedição Nexus em 2027-01-01 (P4.2-04 UI — Turnos e horas). */
// Testes de regressão da P4.2-04 no console: dicionário PT-BR do adendo
// Design/UX Rev. 2 (sha256 c71226a0…), formatadores de fuso/duração sem fuso
// do navegador, literais de erro/estado, cliente same-origin do contrato
// p4204-v1 (head abda8eec), payloads fechados, menu Equipe e estrutura da UI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const consoleRoot = join(here, '..', '..');
const repoRoot = join(consoleRoot, '..');
const read = (...partes) => readFileSync(join(consoleRoot, ...partes), 'utf8');
const helperPath = join(consoleRoot, 'app', 'utils', 'nexus-p42-04.js');
const servicePath = join(consoleRoot, 'app', 'services', 'nexus-p4209-flags.js');
const menuPath = join(consoleRoot, 'app', 'utils', 'nexus-equipe-menu.js');
const componentJsPath = join(consoleRoot, 'app', 'components', 'nexus-p4204', 'turnos-e-horas.js');
const componentHbsPath = join(consoleRoot, 'app', 'components', 'nexus-p4204', 'turnos-e-horas.hbs');
const routePath = join(consoleRoot, 'app', 'routes', 'console', 'turnos-e-horas.js');
const templatePath = join(consoleRoot, 'app', 'templates', 'console', 'turnos-e-horas.hbs');
const cssPath = join(consoleRoot, 'app', 'styles', 'nexus-p4-2-04.css');
const ciPath = join(repoRoot, '.github', 'workflows', 'ci.yml');

const helperSource = readFileSync(helperPath, 'utf8');
const serviceJs = readFileSync(servicePath, 'utf8');
const menuJs = readFileSync(menuPath, 'utf8');
const componentJs = readFileSync(componentJsPath, 'utf8');
const componentHbs = readFileSync(componentHbsPath, 'utf8');
const routeJs = readFileSync(routePath, 'utf8');
const templateHbs = readFileSync(templatePath, 'utf8');
const cssJs = readFileSync(cssPath, 'utf8');
const ciYml = readFileSync(ciPath, 'utf8');
const routerJs = read('app', 'router.js');
const routerMapJs = read('router.map.js');
const appCss = read('app', 'styles', 'app.css');
const h = await import(`data:text/javascript;base64,${Buffer.from(helperSource, 'utf8').toString('base64')}`);
const menu = await import(`data:text/javascript;base64,${Buffer.from(menuJs, 'utf8').toString('base64')}`);

function stubFetch(handler) {
    const original = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url, opts = {}) => {
        const call = {
            url: String(url),
            method: (opts.method || 'GET').toUpperCase(),
            headers: { ...(opts.headers || {}) },
            body: opts.body ?? null,
            credentials: opts.credentials,
            cache: opts.cache,
        };
        calls.push(call);
        return handler(call, calls);
    };
    return { calls, restore: () => { globalThis.fetch = original; } };
}
function respostaJson(data, status = 200, { meta = null, headers = {} } = {}) {
    const mapa = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)]));
    return {
        ok: status >= 200 && status < 300,
        status,
        headers: { get: (nome) => mapa[String(nome).toLowerCase()] ?? null },
        async json() {
            return meta === null ? { data } : { data, meta };
        },
    };
}

test('título, subtítulo, seções e navegação da tela são os literais da Rev. 2', () => {
    assert.equal(h.TITULO_TELA, 'Turnos e horas');
    assert.equal(h.SUBTITULO_TELA, 'Turnos, intervalos, horas trabalhadas e disponibilidade da equipe.');
    assert.equal(h.TITULO_SECAO_HORAS, 'Horas de serviço');
    assert.equal(h.TITULO_ABA_HORAS, 'Horas');
    assert.equal(h.SUBTITULO_SECAO_HORAS, 'Horas trabalhadas e registros do motorista no período.');
    assert.equal(h.TITULO_PAINEL_TURNOS, 'Próximos turnos');
    assert.deepEqual(Object.keys(h.DICIONARIO_P4204.secoes), ['turnos', 'horas', 'intervalos', 'escala', 'alteracoes']);
    assert.equal(h.DICIONARIO_P4204.secoes.horas, 'Horas');
    assert.equal(h.P4204_BFF_BASE, '/api/v1/expedicao/turnos');
    assert.equal(h.CONTRATO_P4204, 'p4204-v1');
    assert.equal(h.AVISO_SOMENTE_LEITURA, 'Você tem acesso de leitura. Só um gestor pode alterar turnos, intervalos e escala.');
    assert.equal(h.S12_TITULO, 'Este recurso não está ativado para esta organização.');
    assert.equal(h.S12_DESCRICAO, 'Fale com o administrador da sua organização para ativar este recurso.');
});

test('status do turno, publicação, intervalo, origem, pedido e afastamento', () => {
    assert.equal(h.rotuloStatusTurno('agendado'), 'Agendado');
    assert.equal(h.rotuloStatusTurno('em_andamento'), 'Em andamento');
    assert.equal(h.rotuloStatusTurno('concluido'), 'Concluído');
    assert.equal(h.rotuloStatusTurno('cancelado'), 'Cancelado');
    assert.equal(h.rotuloStatusTurno('upcoming'), 'Agendado');
    assert.equal(h.rotuloStatusTurno('novo_estado'), 'Outro');
    assert.equal(h.rotuloStatusTurno(null), 'Outro');
    assert.equal(h.rotuloPublicacao(null), 'Não publicado');
    assert.equal(h.rotuloPublicacao('2027-01-01T11:00:00Z'), 'Publicado');
    assert.equal(h.turnoPublicado({ publicado_em: '2027-01-01T11:00:00Z' }), true);

    assert.equal(h.rotuloStatusIntervalo('aberto'), 'Em andamento');
    assert.equal(h.rotuloStatusIntervalo('encerrado'), 'Encerrado');
    assert.equal(h.rotuloStatusIntervalo('x'), 'Outro');
    assert.equal(h.rotuloOrigem('console'), 'Console');
    assert.equal(h.rotuloOrigem('app'), 'Aplicativo do motorista');
    assert.equal(h.rotuloOrigem('x'), 'Outro');

    assert.equal(h.rotuloStatusPedido('pendente'), 'Pendente');
    assert.equal(h.rotuloStatusPedido('recusado'), 'Recusado');
    assert.equal(h.rotuloStatusPedido('aprovado'), 'Outro');
    assert.equal(h.rotuloStatusAfastamento('pendente'), 'Pendente');
    assert.equal(h.rotuloStatusAfastamento('aprovado'), 'Aprovado');
    assert.equal(h.rotuloStatusAfastamento('recusado'), 'Recusado');
    assert.equal(h.rotuloStatusAfastamento('cancelado'), 'Cancelado');
    assert.equal(h.rotuloStatusAfastamento('x'), 'Outro');
});

test('auditoria: 16 ações emitidas + 3 reservadas, ator/recurso humanizados, desconhecido → Outro', () => {
    const emitidas = [
        'turno.criado',
        'turno.atualizado',
        'turno.publicado',
        'turno.cancelado',
        'intervalo.iniciado',
        'intervalo.encerrado',
        'intervalo.cancelado',
        'jornada.iniciada',
        'jornada.encerrada',
        'escala.horarios_atualizados',
        'escala.horarios_aprovados',
        'escala.horarios_recusados',
        'escala.afastamento_solicitado',
        'escala.afastamento_aprovado',
        'escala.afastamento_recusado',
        'escala.afastamento_cancelado',
    ];
    for (const acao of emitidas) {
        assert.notEqual(h.rotuloAcaoAuditoria(acao), 'Outro', acao);
        assert.notEqual(h.rotuloAcaoAuditoria(acao), acao, acao);
    }
    assert.equal(h.rotuloAcaoAuditoria('turno.publicado'), 'Turno publicado');
    assert.equal(h.rotuloAcaoAuditoria('intervalo.cancelado'), 'Intervalo cancelado');
    assert.equal(h.rotuloAcaoAuditoria('jornada.iniciada'), 'Jornada iniciada');
    assert.equal(h.rotuloAcaoAuditoria('jornada.encerrada'), 'Jornada encerrada');
    assert.equal(h.rotuloAcaoAuditoria('escala.horarios_atualizados'), 'Horários atualizados');
    assert.equal(h.rotuloAcaoAuditoria('turno.visto'), 'Turno visto');
    assert.equal(h.rotuloAcaoAuditoria('turno.excluido'), 'Turno excluído');
    assert.equal(h.rotuloAcaoAuditoria('escala.recorrente_criada'), 'Escala recorrente criada');
    assert.equal(h.rotuloAcaoAuditoria('modulo.novo'), 'Outro');
    assert.equal(h.rotuloAtorAuditoria('usuario'), 'Usuário');
    assert.equal(h.rotuloAtorAuditoria('api_key'), 'Chave de API da organização');
    assert.equal(h.rotuloAtorAuditoria('motorista'), 'Aplicativo do motorista');
    assert.equal(h.rotuloAtorAuditoria('sistema'), 'Sistema');
    assert.equal(h.rotuloAtorAuditoria('x'), 'Outro');
    assert.equal(h.rotuloRecursoAuditoria('turno'), 'Turno');
    assert.equal(h.rotuloRecursoAuditoria('disponibilidade'), 'Escala');
    assert.equal(h.rotuloRecursoAuditoria('escala'), 'Escala');
    assert.equal(h.rotuloRecursoAuditoria('ausencia'), 'Afastamento');
    assert.equal(h.rotuloRecursoAuditoria('novo'), 'Outro');
});

test('horas/jornada v1: situação, fatos, literais e reservados sem renderização', () => {
    assert.equal(h.rotuloSituacaoJornada('sem_regra'), 'Sem regra configurada');
    assert.equal(h.rotuloSituacaoJornada('em_dia'), 'Em dia');
    assert.equal(h.rotuloSituacaoJornada('proximo_limite'), 'Próximo do limite');
    assert.equal(h.rotuloSituacaoJornada('limite_atingido'), 'Limite atingido');
    assert.equal(h.rotuloSituacaoJornada('x'), 'Outro');
    assert.equal(h.SEM_REGRA_JORNADA, 'Nenhuma regra de jornada configurada para esta organização.');
    assert.equal(h.TITULO_RESUMO, 'Resumo do período');
    assert.equal(h.TITULO_SITUACAO, 'Situação da jornada');
    assert.equal(h.TITULO_DISPO, 'Horas em que o motorista pode trabalhar');
    assert.equal(h.TITULO_AFASTAMENTOS, 'Afastamentos e exceções');
    assert.equal(h.TITULO_JORNADAS, 'Jornadas registradas');
    assert.equal(h.TEXTO_RESUMO_NOTA, 'Planejado: soma dos turnos não cancelados no período. Trabalhado: soma das jornadas. Intervalos: soma dos intervalos.');
    assert.equal(h.rotuloRegraJornada('eu'), 'União Europeia (CE 561/2006)');
    assert.equal(h.rotuloRegraJornada('us_fmcsa'), 'Estados Unidos (FMCSA)');
    assert.equal(h.rotuloRegraJornada(null), h.SEM_REGRA_JORNADA);
    assert.equal(h.BLOCOS_HORAS.break, 'Direção desde o último intervalo');
    assert.equal(h.BLOCOS_HORAS.week_duty_8_days, 'Trabalho em 8 dias');
    assert.equal(h.rotuloSegmentoJornada('break'), 'Intervalo');
});

test('dias da semana, folga e calendário no fuso da organização', () => {
    assert.deepEqual(h.DIAS_SEMANA_LONGO, ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo']);
    assert.deepEqual(h.DIAS_SEMANA_CURTO, ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']);
    assert.equal(h.formatarValorDia({ available: true, from: '08:00', to: '17:00' }), '08:00–17:00');
    assert.equal(h.formatarValorDia({ available: false }), 'Folga');
    assert.equal(h.formatarValorDia({ available: null }), '—');
    assert.equal(h.rotuloLeitorDia({ available: null }), 'Sem horário definido');
    assert.equal(h.formatarFaixaHorario('09:00', '18:00'), '09:00–18:00');

    const semana = h.semanaDeData('2027-01-06');
    assert.equal(semana.inicio, '2027-01-04');
    assert.equal(semana.fim, '2027-01-10');
    assert.equal(semana.rotulo, 'Semana de 04/01/2027 a 10/01/2027');
    assert.equal(semana.dias.length, 7);
    assert.equal(semana.dias[2].rotuloCurto, 'Qua 6');
    assert.equal(semana.dias[2].rotuloLongo, 'Quarta-feira, 6 de janeiro');
    assert.equal(h.somarDiasData('2027-01-04', -7), '2026-12-28');
    assert.equal(h.somarDiasData('2027-01-04', 7), '2027-01-11');
    assert.equal(h.hojeNoFuso('America/Sao_Paulo', new Date('2027-01-01T02:30:00Z')), '2026-12-31');
    assert.equal(h.hojeNoFuso('Asia/Tokyo', new Date('2027-01-01T02:30:00Z')), '2027-01-01');
});

test('fuso: instantes com deslocamento do servidor; datetime-local interpretado no fuso da org', () => {
    assert.equal(h.formatarInstante('2027-01-01T14:40:00Z', 'America/Sao_Paulo'), '01/01/2027 11:40 (UTC−03:00)');
    assert.equal(h.formatarInstante('2027-01-01T14:40:00Z', 'Asia/Tokyo'), '01/01/2027 23:40 (UTC+09:00)');
    assert.equal(h.formatarInstante('2027-07-01T12:00:00Z', 'America/New_York'), '01/07/2027 08:00 (UTC−04:00)');
    assert.equal(h.formatarInstante(null, 'America/Sao_Paulo'), 'Não informado');
    // independe do TZ do navegador: o resultado é o mesmo em dois fusos locais diferentes
    const originalTz = process.env.TZ;
    try {
        process.env.TZ = 'Asia/Tokyo';
        const tokyoHost = h.formatarInstante('2027-01-01T14:40:00Z', 'America/Sao_Paulo');
        process.env.TZ = 'America/Los_Angeles';
        const laHost = h.formatarInstante('2027-01-01T14:40:00Z', 'America/Sao_Paulo');
        assert.equal(tokyoHost, '01/01/2027 11:40 (UTC−03:00)');
        assert.equal(laHost, tokyoHost);
    } finally {
        if (originalTz === undefined) delete process.env.TZ;
        else process.env.TZ = originalTz;
    }
    assert.equal(h.fusoOffsetTexto('2027-01-01T14:40:00Z', 'America/Sao_Paulo'), 'UTC−03:00');
    assert.equal(h.localParaUtcIso('2027-01-06T08:00', 'America/Sao_Paulo'), '2027-01-06T11:00:00.000Z');
    assert.equal(h.localParaUtcIso('2027-07-01T08:00', 'America/New_York'), '2027-07-01T12:00:00.000Z');
    assert.equal(h.utcIsoParaLocalInput('2027-01-06T11:00:00Z', 'America/Sao_Paulo'), '2027-01-06T08:00');
    assert.equal(h.localParaUtcIso('', 'America/Sao_Paulo'), null);
    assert.equal(h.dataNoFuso('2027-01-01T02:30:00Z', 'America/Sao_Paulo'), '2026-12-31');
    assert.equal(h.formatarHoraNoFuso('2027-01-01T11:00:00Z', 'America/Sao_Paulo'), '08:00');
    assert.equal(h.formatarData('2027-01-06'), '06/01/2027');
    assert.equal(h.formatarData(null), 'Não informado');
});

test('duração: segundos exatos por truncamento (0 min / menos de 1 min / Xh / Xh Ymin)', () => {
    assert.equal(h.formatarDuracaoSegundos(0), '0 min');
    assert.equal(h.formatarDuracaoSegundos(30), 'menos de 1 min');
    assert.equal(h.formatarDuracaoSegundos(59), 'menos de 1 min');
    assert.equal(h.formatarDuracaoSegundos(60), '1 min');
    assert.equal(h.formatarDuracaoSegundos(2700), '45 min');
    assert.equal(h.formatarDuracaoSegundos(3600), '1h');
    assert.equal(h.formatarDuracaoSegundos(5400), '1h 30min');
    assert.equal(h.formatarDuracaoSegundos(28800), '8h');
    assert.equal(h.formatarDuracaoSegundos(86399), '23h 59min');
    assert.equal(h.formatarDuracaoSegundos(-1), 'Não informado');
    assert.equal(h.duracaoEntreInstantes('2027-01-06T11:00:00Z', '2027-01-06T12:30:00Z'), 5400);
    assert.equal(h.duracaoEntreInstantes('2027-01-06T12:30:00Z', '2027-01-06T11:00:00Z'), null);
});

test('mensagens de erro por status/código e mensagens de campo do 422', () => {
    assert.equal(h.mensagemErro(401, { codigo: 'unauthenticated' }), 'Sua sessão expirou. Entre novamente.');
    assert.equal(h.mensagemErro(403, { contexto: 'leitura', codigo: 'forbidden_role' }), h.ERRO_LEITURA_403);
    assert.equal(h.mensagemErro(403, { contexto: 'acao', codigo: 'forbidden_role' }), h.ERRO_ESCRITA_403);
    assert.equal(h.mensagemErro(404, { codigo: 'modulo_desativado' }), h.S12_TITULO);
    for (const [recurso, literal] of Object.entries({
        motorista: 'Motorista não encontrado.',
        turno: 'Turno não encontrado.',
        intervalo: 'Intervalo não encontrado.',
        jornada: 'Jornada não encontrada.',
        afastamento: 'Afastamento não encontrado.',
        pedido: 'Pedido não encontrado.',
    })) {
        assert.equal(h.mensagemErro(404, { codigo: 'nao_encontrado', recurso }), literal);
    }
    for (const [codigo, literal] of Object.entries({
        conflito_de_versao: h.ERRO_409_TURNO,
        turno_sobreposto: 'Este turno se sobrepõe a outro turno do motorista. Ajuste os horários.',
        transicao_invalida: 'Não é possível fazer essa alteração no estado atual do turno. Atualize a página.',
        intervalo_aberto: 'O motorista já está em intervalo.',
        intervalo_sobreposto: 'Este intervalo se sobrepõe a outro intervalo do motorista. Ajuste os horários.',
        intervalo_encerrado: 'Este intervalo já foi encerrado. Atualize a página.',
        jornada_aberta: 'O motorista já está em jornada.',
        jornada_sobreposta: 'Esta jornada se sobrepõe a outra jornada do motorista. Ajuste os horários.',
        jornada_encerrada: 'Esta jornada já foi encerrada. Atualize a página.',
        sem_pedido_pendente: 'Não há pedido de horários pendente. Atualize a página.',
        ausencia_sobreposta: 'Este afastamento se sobrepõe a outro afastamento do motorista.',
        ausencia_ja_revisada: 'Este afastamento já foi revisado. Atualize a página.',
        idempotency_em_andamento: 'A ação ainda está sendo processada. Aguarde um momento e tente novamente.',
        idempotency_conflito: 'Não foi possível concluir a ação. Recarregue a página e tente novamente.',
    })) {
        assert.equal(h.mensagemErro(409, { codigo }), literal, codigo);
    }
    assert.equal(h.mensagemErro(403, { codigo: 'csrf_token_invalido' }), 'Não foi possível validar sua sessão. Recarregue a página e tente novamente.');
    assert.equal(h.mensagemErro(413, { codigo: 'payload_muito_grande' }), 'O conteúdo enviado é grande demais.');
    assert.equal(h.mensagemErro(422, { codigo: 'payload_invalido' }), 'Não foi possível salvar. Corrija os campos destacados.');
    assert.equal(h.mensagemErro(429, { codigo: 'muitas_requisicoes', retryAfterSec: 17 }), 'Muitas tentativas. Aguarde um momento e tente novamente. Tentar novamente em 17 s');
    assert.equal(h.mensagemErro(429, { codigo: 'muitas_requisicoes' }), 'Muitas tentativas. Aguarde um momento e tente novamente.');
    assert.equal(h.mensagemErro(503, { codigo: 'indisponivel', contexto: 'acao' }), 'Não foi possível concluir a ação agora. Tente novamente em instantes.');
    assert.equal(h.mensagemErro(503, { codigo: 'indisponivel', contexto: 'leitura' }), 'Não foi possível carregar agora. Tente novamente em instantes.');
    assert.equal(h.mensagemErro(500, { contexto: 'acao' }), 'Não foi possível salvar. Tente novamente.');
    assert.equal(h.mensagemErro(0, { contexto: 'acao' }), 'Não foi possível salvar. Tente novamente.');

    assert.equal(h.mensagemCampo('inicio_em', 'obrigatorio'), 'Informe a data e hora de início.');
    assert.equal(h.mensagemCampo('fim_em', 'obrigatorio'), 'Informe a data e hora de fim.');
    assert.equal(h.mensagemCampo('fim_em', 'depois'), 'O horário final deve ser depois do horário inicial.');
    assert.equal(h.mensagemCampo('fim_em', 'duracao_24h'), 'A duração não pode passar de 24 horas.');
    assert.equal(h.mensagemCampo('titulo', 'muito_longo'), 'O título deve ter no máximo 120 caracteres.');
    assert.equal(h.mensagemCampo('notas', 'muito_longo'), 'As observações devem ter no máximo 500 caracteres.');
    assert.equal(h.mensagemCampo('motivo', 'muito_longo'), 'O motivo deve ter no máximo 200 caracteres.');
    assert.equal(h.mensagemCampo('duracao_prevista_min', 'fora_do_limite'), 'A duração prevista deve ser de 1 a 240 minutos.');
    assert.equal(h.mensagemCampo('ate', 'anterior'), 'A data final deve ser igual ou posterior à data inicial.');
    assert.equal(h.mensagemCampo('ate', 'mais_de_60_dias'), 'O afastamento não pode passar de 60 dias.');
    assert.equal(h.mensagemCampo('semanal', 'invalido'), 'Escolha uma opção para cada dia da semana.');
    assert.equal(h.mensagemCampo('semanal.0.to', 'formato'), 'Informe um horário válido (HH:MM).');
    assert.equal(h.mensagemCampo('desconhecido', 'x'), 'Valor inválido.');
    assert.equal(h.mensagemCampo('inicio_em', 'Informe a data e hora de início.'), 'Informe a data e hora de início.');
    assert.deepEqual(h.errosCampoNormalizados({ inicio_em: 'obrigatorio' }), { inicio_em: 'Informe a data e hora de início.' });
    assert.equal(h.mensagemErroCargaP4204('turnos', { status: 403 }), h.ERRO_LEITURA_403);
    assert.equal(h.mensagemErroCargaP4204('turnos', { status: 404 }, { recurso: 'motorista' }), 'Motorista não encontrado.');
    assert.equal(h.mensagemErroCargaP4204('turnos', { status: 500 }), 'Não foi possível carregar os turnos.');
    assert.equal(h.mensagemErroCargaP4204('horas', { status: 503 }), 'Não foi possível carregar agora. Tente novamente em instantes.');
});

test('confirmações, corpos, sucessos e ajudas são os literais da Rev. 2', () => {
    assert.equal(h.CONFIRMACOES.publicarTurno, 'Publicar turno?');
    assert.equal(h.CONFIRMACOES.publicarTurnoCorpo, 'O turno passará a aparecer para o motorista no aplicativo do motorista.');
    assert.equal(h.CONFIRMACOES.iniciarTurno, 'Iniciar turno?');
    assert.equal(h.CONFIRMACOES.iniciarTurnoCorpo, 'O turno passará para Em andamento.');
    assert.equal(h.CONFIRMACOES.concluirTurno, 'Concluir turno?');
    assert.equal(h.CONFIRMACOES.concluirTurnoCorpo, 'O turno passará para Concluído. Esta ação não pode ser desfeita.');
    assert.equal(h.CONFIRMACOES.cancelarTurno, 'Cancelar turno?');
    assert.match(h.CONFIRMACOES.cancelarTurnoCorpo, /não poderá ser reaberto/);
    assert.equal(h.CONFIRMACOES.iniciarIntervalo('Ana'), 'Iniciar intervalo para Ana?');
    assert.equal(h.CONFIRMACOES.encerrarIntervalo('Ana'), 'Encerrar intervalo de Ana?');
    assert.equal(h.CONFIRMACOES.cancelarIntervalo, 'Cancelar intervalo?');
    assert.equal(h.CONFIRMACOES.iniciarJornada('Ana'), 'Iniciar jornada para Ana?');
    assert.equal(h.CONFIRMACOES.iniciarJornadaCorpo, 'A jornada será registrada com início agora.');
    assert.equal(h.CONFIRMACOES.encerrarJornada('Ana'), 'Encerrar jornada de Ana?');
    assert.equal(h.CONFIRMACOES.encerrarJornadaCorpo, 'A jornada em andamento será encerrada agora.');
    assert.equal(h.CONFIRMACOES.aprovarHoras, 'Aprovar estes horários?');
    assert.equal(h.CONFIRMACOES.aprovarHorasCorpo, 'Os horários pedidos pelo motorista passarão a ser os horários planejados.');
    assert.equal(h.CONFIRMACOES.recusarHorarios, 'Recusar estes horários?');
    assert.equal(h.CONFIRMACOES.recusarHorariosCorpo, 'O motorista verá o pedido como recusado no aplicativo do motorista.');
    assert.equal(h.CONFIRMACOES.cancelarAfastamento, 'Cancelar afastamento pendente?');
    assert.equal(
        h.CONFIRMACOES.cancelarAfastamentoCorpo,
        'O afastamento pendente será cancelado e continuará registrado como Cancelado. O motorista verá o afastamento como cancelado no aplicativo do motorista.'
    );
    for (const [chave, literal] of Object.entries({
        turnoCriado: 'Turno criado.',
        turnoAtualizado: 'Turno atualizado.',
        turnoPublicado: 'Turno publicado.',
        turnoIniciado: 'Turno iniciado.',
        turnoConcluido: 'Turno concluído.',
        turnoCancelado: 'Turno cancelado.',
        intervaloIniciado: 'Intervalo iniciado.',
        intervaloEncerrado: 'Intervalo encerrado.',
        intervaloCancelado: 'Intervalo cancelado.',
        jornadaIniciada: 'Jornada iniciada.',
        jornadaEncerrada: 'Jornada encerrada.',
        horariosAtualizados: 'Horários atualizados.',
        horariosAprovados: 'Horários aprovados.',
        horariosRecusados: 'Horários recusados.',
        afastamentoAdicionado: 'Afastamento adicionado.',
        afastamentoAprovado: 'Afastamento aprovado.',
        afastamentoRecusado: 'Afastamento recusado.',
        afastamentoCancelado: 'Afastamento cancelado.',
    })) {
        assert.equal(h.SUCESSOS[chave], literal, chave);
    }
    assert.equal(h.AJUDA_INICIAR_INTERVALO, 'O motorista continua online e compartilhando a localização, mas não recebe novos pedidos enquanto o intervalo estiver aberto.');
    assert.equal(h.AJUDA_ENCERRAR_INTERVALO, 'O motorista volta a ficar disponível para novos pedidos.');
    assert.equal(h.AJUDA_CANCELAR_INTERVALO, 'O intervalo aberto será cancelado e deixará de aparecer na lista. O motorista volta a ficar disponível para novos pedidos.');
    assert.equal(h.TEXTO_PEDIDO_HORARIOS, 'O motorista pediu estes horários pelo aplicativo do motorista. Aprove para que passem a ser os horários planejados, ou recuse para manter os horários atuais.');
    assert.equal(h.TEXTO_PEDIDO_RECUSADO, 'Você recusou os horários que o motorista pediu por último.');
    assert.equal(h.AVISO_SUBSTITUIR_ESCALA, 'Salvar substitui a escala semanal atual e descarta qualquer pedido do motorista.');
    assert.equal(h.TEXTO_FUSO_FORMULARIO('America/Sao_Paulo'), 'Horário no fuso da organização (America/Sao_Paulo).');
});

test('dicionário e textos visíveis não contêm termos proibidos, UUID, ISO ou referência interna', () => {
    const visiveis = [
        h.TITULO_TELA,
        h.SUBTITULO_TELA,
        h.SUBTITULO_SECAO_HORAS,
        h.SUBTITULO_SECAO_INTERVALOS,
        h.SUBTITULO_SECAO_ESCALA,
        h.TEXTO_AUDITORIA_SOMENTE_LEITURA,
        h.AVISO_SOMENTE_LEITURA,
        h.AJUDA_INICIAR_INTERVALO,
        h.AJUDA_ENCERRAR_INTERVALO,
        h.AJUDA_CANCELAR_INTERVALO,
        h.TEXTO_PEDIDO_HORARIOS,
        h.TEXTO_PEDIDO_RECUSADO,
        h.AVISO_EDITAR_HORARIOS,
        h.AVISO_SUBSTITUIR_ESCALA,
        h.AVISO_PUBLICAR_TURNO,
        h.TEXTO_RESUMO_NOTA,
        h.SEM_REGRA_JORNADA,
        h.AVISO_SOMENTE_LEITURA,
        h.S12_TITULO,
        h.S12_DESCRICAO,
        h.ERRO_LEITURA_403,
        h.ERRO_ESCRITA_403,
        h.ERRO_SESSAO,
        h.ERRO_CSRF,
        h.ERRO_422_GERAL,
        h.ERRO_429,
        h.ERRO_503,
        h.ERRO_503_CARGA,
        h.ERRO_SALVAR,
        ...Object.values(h.CONFIRMACOES).map((v) => (typeof v === 'function' ? v('Motorista Exemplo') : v)),
        ...Object.values(h.SUCESSOS),
        ...Object.values(h.CARREGANDO),
        ...Object.values(h.VAZIOS),
        ...Object.values(h.ERROS_CARGA),
        ...Object.values(h.ERROS_404),
        ...Object.values(h.MENSAGENS_CAMPO),
        ...Object.values(h.ACOES_TURNO),
        ...Object.values(h.ACOES_INTERVALO),
        ...Object.values(h.ACOES_JORNADA),
        ...Object.values(h.ACOES_ESCALA),
        ...h.DIAS_SEMANA_LONGO,
        ...h.DIAS_SEMANA_CURTO,
    ];
    for (const texto of visiveis) {
        assert.deepEqual(h.encontrarTextosProibidos(texto), [], `texto visível com termo proibido: ${texto}`);
        assert.ok(!/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i.test(texto), `UUID em texto visível: ${texto}`);
        assert.ok(!/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(texto), `ISO-8601 em texto visível: ${texto}`);
        assert.ok(!/P4\.2-|p4204-v1|L10/.test(texto), `referência interna em texto visível: ${texto}`);
    }
    assert.ok(h.encontrarTextosProibidos('Fleet-Ops').includes('Fleet-Ops'));
    assert.ok(h.encontrarTextosProibidos('OnBreak').includes('OnBreak'));
    assert.ok(h.encontrarTextosProibidos('HOS').includes('HOS'));
    assert.ok(h.encontrarTextosProibidos('em_andamento').includes('em_andamento'));
    assert.ok(h.encontrarTextosProibidos('turno.criado').includes('turno.criado'));
    assert.ok(h.encontrarTextosProibidos('O afastamento pendente será cancelado.').length === 0);
    assert.ok(h.encontrarTextosProibidos('Pendente').length === 0);
    assert.ok(h.encontrarTextosProibidos('pendente').includes('pendente'));
});

test('cliente same-origin p4204-v1: caminho fechado, query determinística, CSRF e Idempotency-Key', async () => {
    assert.equal(h.caminhoTurnosP4204('/api/v1/expedicao/turnos'), '/api/v1/expedicao/turnos');
    assert.equal(h.caminhoTurnosP4204('/api/v1/expedicao/turnos/intervalos/abc'), '/api/v1/expedicao/turnos/intervalos/abc');
    assert.equal(h.caminhoTurnosP4204('/api/v1/expedicao/turnos/../outra'), null);
    assert.equal(h.caminhoTurnosP4204('https://evil.invalid/api/v1/expedicao/turnos'), null);
    assert.equal(h.caminhoTurnosP4204('/api/v1/expedicao/rastreio'), null);
    assert.equal(h.caminhoTurnosP4204('/api/v1/expedicao/turnos?x=1'), null);
    assert.equal(h.caminhoTurnosP4204('/api/v1/expedicao/turnos//x'), null);
    assert.equal(h.montarQueryP4204({ limite: 50, de: '2027-01-01', motorista: null, ate: '2027-01-07' }), '?ate=2027-01-07&de=2027-01-01&limite=50');
    const chave = h.gerarIdempotencyKeyP4204();
    assert.match(chave, /^[A-Za-z0-9._:-]{8,200}$/);
    assert.equal(h.chaveIdempotenciaValida(chave), true);

    const stub = stubFetch(() => respostaJson({ id: 'turno-1' }, 201));
    try {
        const r = await h.requisitarP4204('/api/v1/expedicao/turnos', {
            method: 'POST',
            body: { motorista_id: 'm1', inicio_em: '2027-01-06T11:00:00Z', fim_em: '2027-01-06T20:00:00Z' },
            ctx: { csrf_token: 'csrf-sintetico' },
            idempotencyKey: 'chave-sintetica-0001',
        });
        assert.equal(r.data.id, 'turno-1');
        assert.equal(r.status, 201);
        const c = stub.calls[0];
        assert.equal(c.url, '/api/v1/expedicao/turnos');
        assert.equal(c.method, 'POST');
        assert.equal(c.credentials, 'same-origin');
        assert.equal(c.cache, 'no-store');
        assert.equal(c.headers['Content-Type'], 'application/json');
        assert.equal(c.headers.Accept, 'application/json');
        assert.equal(c.headers['X-CSRF-Token'], 'csrf-sintetico');
        assert.equal(c.headers['Idempotency-Key'], 'chave-sintetica-0001');
        assert.deepEqual(JSON.parse(c.body), { motorista_id: 'm1', inicio_em: '2027-01-06T11:00:00Z', fim_em: '2027-01-06T20:00:00Z' });

        await h.requisitarP4204('/api/v1/expedicao/turnos', { method: 'GET', query: { de: '2027-01-01', ate: '2027-01-07' } });
        const get = stub.calls[1];
        assert.equal(get.url, '/api/v1/expedicao/turnos?ate=2027-01-07&de=2027-01-01');
        assert.equal(get.body, null);
        assert.equal(get.headers['Idempotency-Key'], undefined);
        assert.equal(get.headers['Content-Type'], undefined);

        await h.requisitarP4204('/api/v1/expedicao/turnos', { method: 'POST', body: {}, ctx: { csrf_token: 'csrf-sintetico' } });
        assert.equal(h.chaveIdempotenciaValida(stub.calls[2].headers['Idempotency-Key']), true);
    } finally {
        stub.restore();
    }

    const stub204 = stubFetch(() => ({ ok: true, status: 204, headers: { get: () => null }, async json() { throw new Error('sem corpo'); } }));
    try {
        const del = await h.requisitarP4204('/api/v1/expedicao/turnos/ausencias/a1', { method: 'DELETE', ctx: { csrf_token: 'csrf-sintetico' } });
        assert.equal(del.data, null);
        assert.equal(del.status, 204);
    } finally {
        stub204.restore();
    }
});

test('cliente: erros → ErroP4204 com literal PT-BR, Retry-After, erros por campo e replay', async () => {
    const original = globalThis.fetch;
    try {
        globalThis.fetch = async () => ({
            ok: false,
            status: 429,
            headers: { get: (nome) => (nome.toLowerCase() === 'retry-after' ? '17' : null) },
            json: async () => ({ error: 'Too many requests', codigo: 'muitas_requisicoes' }),
        });
        await assert.rejects(
            () => h.requisitarP4204('/api/v1/expedicao/turnos', { method: 'GET', contexto: 'leitura' }),
            (e) => e instanceof h.ErroP4204 && e.status === 429 && e.retryAfterSec === 17 && e.message === 'Muitas tentativas. Aguarde um momento e tente novamente. Tentar novamente em 17 s'
        );

        globalThis.fetch = async () => ({ ok: false, status: 404, headers: { get: () => null }, json: async () => ({ error: 'Not found', codigo: 'modulo_desativado' }) });
        await assert.rejects(
            () => h.requisitarP4204('/api/v1/expedicao/turnos', { method: 'GET' }),
            (e) => e.message === h.S12_TITULO && e.codigo === 'modulo_desativado'
        );

        globalThis.fetch = async () => ({
            ok: false,
            status: 422,
            headers: { get: () => null },
            json: async () => ({ error: 'Unprocessable', codigo: 'payload_invalido', erros: { inicio_em: 'obrigatorio' } }),
        });
        await assert.rejects(
            () => h.requisitarP4204('/api/v1/expedicao/turnos', { method: 'POST', body: {} }),
            (e) => e.status === 422 && e.codigo === 'payload_invalido' && e.message === h.ERRO_422_GERAL && e.erros.inicio_em === 'obrigatorio'
        );

        globalThis.fetch = async () => ({ ok: false, status: 403, headers: { get: () => null }, json: async () => ({ error: 'Forbidden', codigo: 'forbidden_role' }) });
        await assert.rejects(
            () => h.requisitarP4204('/api/v1/expedicao/turnos', { method: 'GET', contexto: 'leitura' }),
            (e) => e.message === h.ERRO_LEITURA_403
        );
        await assert.rejects(
            () => h.requisitarP4204('/api/v1/expedicao/turnos', { method: 'POST', body: {} }),
            (e) => e.message === h.ERRO_ESCRITA_403
        );

        globalThis.fetch = async () => {
            throw new Error('rede');
        };
        await assert.rejects(
            () => h.requisitarP4204('/api/v1/expedicao/turnos', { method: 'POST', body: {} }),
            (e) => e.status === 0 && e.message === h.ERRO_SALVAR
        );

        globalThis.fetch = async () => ({
            ok: true,
            status: 200,
            headers: { get: (nome) => (nome.toLowerCase() === 'idempotency-replayed' ? 'true' : null) },
            json: async () => ({ data: { id: 't1' } }),
        });
        const replay = await h.requisitarP4204('/api/v1/expedicao/turnos', { method: 'POST', body: {} });
        assert.equal(replay.replayed, true);
    } finally {
        globalThis.fetch = original;
    }
});

test('wrappers do contrato: rotas, métodos, payloads fechados e sem timezone em query/PUT', async () => {
    const ctx = { csrf_token: 'csrf' };
    const stub = stubFetch((call) => {
        if (call.method === 'DELETE') return { ok: true, status: 204, headers: { get: () => null }, async json() { throw new Error('sem corpo'); } };
        return respostaJson({ id: 'id-1', versao: 1 }, 200, { meta: { timezone: 'America/Sao_Paulo', tem_mais: false, cursor: null } });
    });
    const uuid = '11111111-1111-4111-8111-111111111111';
    const uuid2 = '22222222-2222-4222-8222-222222222222';
    try {
        await h.carregarContextoP4204();
        assert.equal(stub.calls.at(-1).url, '/api/v1/expedicao/console/context');
        await h.listarMotoristasP4204();
        assert.equal(stub.calls.at(-1).url, '/api/v1/expedicao/drivers?limit=100');

        await h.listarTurnosP4204({ motorista: uuid, de: '2027-01-04', ate: '2027-01-10' }, ctx);
        const turnosList = stub.calls.at(-1);
        assert.equal(turnosList.method, 'GET');
        assert.match(turnosList.url, /^\/api\/v1\/expedicao\/turnos\?/);
        assert.match(turnosList.url, /de=2027-01-04/);
        assert.match(turnosList.url, /ate=2027-01-10/);
        assert.match(turnosList.url, /limite=200/);
        assert.doesNotMatch(turnosList.url, /timezone/);
        assert.equal(turnosList.headers['Idempotency-Key'], undefined);

        await h.criarTurnoP4204({ motorista_id: uuid, inicio_em: '2027-01-06T11:00:00Z', fim_em: '2027-01-06T20:00:00Z' }, ctx, 'chave-0001');
        let c = stub.calls.at(-1);
        assert.equal(c.method, 'POST');
        assert.equal(c.url, '/api/v1/expedicao/turnos');
        assert.equal(c.headers['Idempotency-Key'], 'chave-0001');
        assert.equal(c.headers['X-CSRF-Token'], 'csrf');
        assert.deepEqual(JSON.parse(c.body), { motorista_id: uuid, inicio_em: '2027-01-06T11:00:00Z', fim_em: '2027-01-06T20:00:00Z' });

        await h.editarTurnoP4204(uuid, { versao: 2, titulo: 'Novo' }, ctx, 'chave-0002');
        c = stub.calls.at(-1);
        assert.equal(c.method, 'PATCH');
        assert.equal(c.url, `/api/v1/expedicao/turnos/${uuid}`);
        assert.deepEqual(JSON.parse(c.body), { versao: 2, titulo: 'Novo' });

        await h.publicarTurnoP4204(uuid, ctx, 'chave-0003');
        c = stub.calls.at(-1);
        assert.equal(c.method, 'POST');
        assert.equal(c.url, `/api/v1/expedicao/turnos/${uuid}/publicar`);
        assert.deepEqual(JSON.parse(c.body), {});

        await h.cancelarTurnoP4204(uuid, { motivo: 'Remarcado' }, ctx, 'chave-0004');
        c = stub.calls.at(-1);
        assert.equal(c.method, 'POST');
        assert.equal(c.url, `/api/v1/expedicao/turnos/${uuid}/cancelar`);
        assert.deepEqual(JSON.parse(c.body), { motivo: 'Remarcado' });

        await h.carregarHorasP4204({ motorista: uuid }, ctx);
        c = stub.calls.at(-1);
        assert.equal(c.method, 'GET');
        assert.match(c.url, /^\/api\/v1\/expedicao\/turnos\/horas\?/);
        assert.match(c.url, new RegExp(`motorista=${uuid}`));
        assert.doesNotMatch(c.url, /timezone/);

        await h.listarJornadasP4204({ motorista: uuid }, ctx);
        assert.match(stub.calls.at(-1).url, /^\/api\/v1\/expedicao\/turnos\/jornadas\?/);
        await h.iniciarJornadaP4204({ motorista_id: uuid }, ctx, 'chave-0005');
        c = stub.calls.at(-1);
        assert.equal(c.method, 'POST');
        assert.equal(c.url, '/api/v1/expedicao/turnos/jornadas');
        assert.deepEqual(JSON.parse(c.body), { motorista_id: uuid });
        await h.encerrarJornadaP4204(uuid2, '2027-01-06T20:00:00.000Z', ctx, 'chave-0006');
        c = stub.calls.at(-1);
        assert.equal(c.method, 'PATCH');
        assert.equal(c.url, `/api/v1/expedicao/turnos/jornadas/${uuid2}`);
        assert.deepEqual(JSON.parse(c.body), { fim_em: '2027-01-06T20:00:00.000Z' });

        await h.listarIntervalosP4204({ motorista: uuid }, ctx);
        assert.match(stub.calls.at(-1).url, /^\/api\/v1\/expedicao\/turnos\/intervalos\?/);
        await h.iniciarIntervaloP4204({ motorista_id: uuid }, ctx, 'chave-0007');
        c = stub.calls.at(-1);
        assert.equal(c.method, 'POST');
        assert.equal(c.url, '/api/v1/expedicao/turnos/intervalos');
        assert.deepEqual(JSON.parse(c.body), { motorista_id: uuid });
        await h.iniciarIntervaloP4204({ motorista_id: uuid, duracao_prevista_min: 30 }, ctx, 'chave-0008');
        assert.deepEqual(JSON.parse(stub.calls.at(-1).body), { motorista_id: uuid, duracao_prevista_min: 30 });
        await h.encerrarIntervaloP4204(uuid2, '2027-01-06T20:00:00.000Z', ctx, 'chave-0009');
        c = stub.calls.at(-1);
        assert.equal(c.method, 'PATCH');
        assert.deepEqual(JSON.parse(c.body), { fim_em: '2027-01-06T20:00:00.000Z' });
        await h.cancelarIntervaloP4204(uuid2, ctx, 'chave-0010');
        c = stub.calls.at(-1);
        assert.equal(c.method, 'DELETE');
        assert.equal(c.url, `/api/v1/expedicao/turnos/intervalos/${uuid2}`);
        assert.equal(c.headers['Idempotency-Key'], 'chave-0010');

        await h.listarDisponibilidadeP4204({ motorista: uuid }, ctx);
        assert.match(stub.calls.at(-1).url, /^\/api\/v1\/expedicao\/turnos\/disponibilidade\?/);
        const semanal = [
            { day: 1, available: true, from: '08:00', to: '17:00' },
            { day: 2, available: null, from: null, to: null },
            { day: 3, available: false, from: null, to: null },
            { day: 4, available: null, from: null, to: null },
            { day: 5, available: null, from: null, to: null },
            { day: 6, available: null, from: null, to: null },
            { day: 7, available: null, from: null, to: null },
        ];
        await h.salvarDisponibilidadeP4204(uuid, semanal, ctx, 'chave-0011');
        c = stub.calls.at(-1);
        assert.equal(c.method, 'PUT');
        assert.equal(c.url, `/api/v1/expedicao/turnos/disponibilidade/${uuid}`);
        assert.deepEqual(JSON.parse(c.body), { semanal });
        assert.equal(c.body.includes('timezone'), false);
        await h.aprovarHorariosP4204(uuid, ctx, 'chave-0012');
        c = stub.calls.at(-1);
        assert.equal(c.url, `/api/v1/expedicao/turnos/disponibilidade/${uuid}/aprovar`);
        assert.deepEqual(JSON.parse(c.body), {});
        await h.recusarHorariosP4204(uuid, { motivo: 'Equipe' }, ctx, 'chave-0013');
        c = stub.calls.at(-1);
        assert.equal(c.url, `/api/v1/expedicao/turnos/disponibilidade/${uuid}/recusar`);
        assert.deepEqual(JSON.parse(c.body), { motivo: 'Equipe' });

        await h.listarAusenciasP4204({ motorista: uuid }, ctx);
        assert.match(stub.calls.at(-1).url, /^\/api\/v1\/expedicao\/turnos\/ausencias\?/);
        await h.criarAusenciaP4204({ motorista_id: uuid, de: '2027-01-10', ate: '2027-01-12', motivo: 'Férias' }, ctx, 'chave-0014');
        c = stub.calls.at(-1);
        assert.equal(c.method, 'POST');
        assert.equal(c.url, '/api/v1/expedicao/turnos/ausencias');
        assert.deepEqual(JSON.parse(c.body), { motorista_id: uuid, de: '2027-01-10', ate: '2027-01-12', motivo: 'Férias' });
        await h.aprovarAusenciaP4204(uuid2, ctx, 'chave-0015');
        assert.equal(stub.calls.at(-1).url, `/api/v1/expedicao/turnos/ausencias/${uuid2}/aprovar`);
        await h.recusarAusenciaP4204(uuid2, {}, ctx, 'chave-0016');
        c = stub.calls.at(-1);
        assert.equal(c.url, `/api/v1/expedicao/turnos/ausencias/${uuid2}/recusar`);
        assert.deepEqual(JSON.parse(c.body), {});
        await h.cancelarAusenciaP4204(uuid2, ctx, 'chave-0017');
        c = stub.calls.at(-1);
        assert.equal(c.method, 'DELETE');
        assert.equal(c.url, `/api/v1/expedicao/turnos/ausencias/${uuid2}`);

        await h.listarAuditoriaP4204({ limite: 50 }, ctx);
        c = stub.calls.at(-1);
        assert.equal(c.method, 'GET');
        assert.match(c.url, /^\/api\/v1\/expedicao\/turnos\/auditoria\?/);
        assert.match(c.url, /limite=50/);
        assert.doesNotMatch(c.url, /cursor=/);
        await h.listarAuditoriaP4204({ limite: 50, cursor: 'abc' }, ctx);
        assert.match(stub.calls.at(-1).url, /cursor=abc/);
    } finally {
        stub.restore();
    }
});

test('menu Equipe › Turnos e horas: só registra com a flag ativa e remove quando desliga', () => {
    assert.equal(menu.MENU_EQUIPE.titulo, 'Equipe');
    assert.equal(menu.MENU_EQUIPE.item.titulo, 'Turnos e horas');
    assert.equal(menu.MENU_EQUIPE.route, 'console.turnos-e-horas');
    assert.equal(menu.MENU_EQUIPE.item.route, 'console.turnos-e-horas');
    const itens = [];
    const registry = {
        getRegistry: (secao, lista) => (secao === 'header' && lista === 'menu-item' ? itens : []),
    };
    const menuService = {
        registerHeaderMenuItem(titulo, rota, opcoes) {
            const principal = { id: 'equipe', slug: 'equipe', title: titulo, route: rota, ...opcoes };
            itens.push(principal);
            for (const sc of opcoes.shortcuts || []) {
                itens.push({ ...sc, title: sc.title, _isShortcut: true, _parentId: principal.id, _parentTitle: titulo });
            }
        },
    };
    itens.removeObject = function (item) {
        const i = this.indexOf(item);
        if (i >= 0) this.splice(i, 1);
    };
    const owner = { lookup: (nome) => (nome === 'service:universe/registry-service' ? registry : nome === 'service:universe/menu-service' ? menuService : null) };
    assert.equal(menu.sincronizarMenuEquipe(owner, false), true);
    assert.equal(itens.length, 0);
    assert.equal(menu.sincronizarMenuEquipe(owner, true), true);
    assert.equal(itens.length, 2);
    assert.equal(itens[0].title, 'Equipe');
    assert.equal(itens[1].title, 'Turnos e horas');
    assert.equal(itens[1]._parentId, 'equipe');
    assert.equal(menu.sincronizarMenuEquipe(owner, true), true);
    assert.equal(itens.length, 2, 'idempotente com a flag já ativa');
    assert.equal(menu.sincronizarMenuEquipe(owner, false), true);
    assert.equal(itens.length, 0);
});

test('serviço reativo de flags acompanha p4_2_04_turnos e sincroniza o menu sem segredo', () => {
    assert.ok(serviceJs.includes("FLAG_TURNOS = 'p4_2_04_turnos'"));
    assert.ok(serviceJs.includes('@tracked turnosAtivo = false'));
    assert.ok(serviceJs.includes('flag === FLAG_TURNOS'));
    assert.ok(serviceJs.includes('turnosAtivo = Boolean(turnos?.habilitada)'));
    assert.ok(serviceJs.includes('sincronizarMenuEquipe'));
    assert.ok(serviceJs.includes('garantirCarregamento()'));
    assert.ok(!/localStorage|sessionStorage|Authorization|Bearer /.test(serviceJs));
    assert.ok(serviceJs.includes('return this._carregando'));
});

test('UI console: rota, template, componente, CSS e CI presentes e sem segredo/storage/log', () => {
    assert.match(routeJs, /export default class ConsoleTurnosEHorasRoute extends Route/);
    assert.match(templateHbs, /<NexusP4204::TurnosEHoras \/>/);
    assert.match(templateHbs, /\{\{window-claim\}\}/);
    assert.match(routerJs, /this\.route\('turnos-e-horas'\);/);
    assert.match(routerMapJs, /this\.route\('turnos-e-horas'\);/);
    assert.match(appCss, /@import 'nexus-p4-2-04\.css';/);
    assert.match(ciYml, /tests\/node\/p42-04-ui\.test\.mjs/);
    assert.doesNotMatch(componentHbs, /<style|<script|http-equiv=|localStorage|sessionStorage|console\.(log|info|debug|warn|error)\(/);
    for (const fonte of [componentJs, componentHbs, helperSource, menuJs]) {
        assert.doesNotMatch(fonte, /localStorage|sessionStorage|indexedDB|console\.(log|info|debug|warn|error)\(/, 'sem storage/log');
        assert.doesNotMatch(fonte, /AIza[0-9A-Za-z_-]{6,}|service_role|Bearer [A-Za-z0-9]/, 'sem chave/segredo');
    }
    assert.match(componentHbs, /data-test-p4204-titulo/);
    assert.match(componentHbs, /role="tablist"/);
    assert.match(componentHbs, /role="tab"/);
    assert.match(componentHbs, /role="tabpanel"/);
    assert.match(componentHbs, /data-test-p4204-seletor-secao/);
    assert.match(componentHbs, /data-test-p4204-nota-leitura/);
    assert.match(componentHbs, /data-test-p4204-desativado/);
    assert.match(componentHbs, /\{\{#in-element this\.dialogHost insertBefore=null\}\}/);
    assert.match(componentHbs, /data-foco-inicial/);
    assert.match(componentHbs, /data-test-p4204-dialogo-motivo/);
    assert.match(componentHbs, /data-test-p4204-acoes-turno/);
    assert.match(componentHbs, /data-test-p4204-acoes-turno/);
    assert.match(componentHbs, /Histórico/);
    assert.ok(componentHbs.includes('Nenhum turno agendado para esta semana.') === false); // texto vem do dicionário/ui
    assert.ok(componentJs.includes('AVISO_SOMENTE_LEITURA'));
    assert.ok(componentJs.includes('SEM_REGRA_JORNADA'));
    assert.ok(componentJs.includes('CONFIRMACOES.cancelarAfastamentoCorpo') === false);
    assert.ok(helperSource.includes("'Cancelar afastamento pendente?'"));
    assert.ok(helperSource.includes('continuará registrado como Cancelado'));
    // CSS: só tokens --fb-*, zero hex novo, alvos mobile ≥44px, sem overflow horizontal
    assert.doesNotMatch(cssJs, /#[0-9a-fA-F]{3,8}\b/);
    assert.match(cssJs, /@media \(width <= 1023px\)/);
    assert.match(cssJs, /min-height: 44px/);
    assert.match(cssJs, /--fb-/);
});

test('componente: lista de ações, campos e estados obrigatórios estão ligados sem recalcular status/regras', () => {
    assert.match(componentJs, /status: tipo === 'turno-iniciar' \? 'em_andamento' : 'concluido'/);
    assert.ok(componentJs.includes('this.papel === \'manager\''));
    assert.ok(componentJs.includes('return !this.jornadaAberta?.id;'));
    assert.ok(componentJs.includes('gerarIdempotencyKeyP4204'));
    assert.ok(componentJs.includes('_reutilizarChave'));
    assert.ok(!/Date\.now\(\).*status|new Date\(.*status/.test(componentJs), 'status não pode ser recalculado por relógio local');
    assert.ok(componentJs.includes('this._instanteAcao()'));
    assert.ok(componentJs.includes('formatarDuracaoSegundos'));
    assert.ok(componentJs.includes('_registrarErroDialogo'));
    assert.ok(componentJs.includes('_focarPrimeiroCampoInvalido'));
    assert.ok(componentJs.includes('receberDialogo') === false);
    for (const metodo of [
        '_iniciar',
        'carregarTurnos',
        'carregarHorasCompleto',
        'carregarIntervalos',
        'carregarEscala',
        'carregarAuditoria',
        'submeterDialogo',
        'fecharDialogo',
        'recarregarAposConflito',
        'tratarTecladoAbas',
        'alternarMenuTurno',
        'tecladoMenuTurno',
    ]) {
        assert.ok(componentJs.includes(metodo), `método ausente: ${metodo}`);
    }
});
