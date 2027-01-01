/* Modificado/adicionado pela Expedição Nexus em 2027-01-01 (P4.2-04 UI — Turnos e horas). */
// Testes de regressão do núcleo P4.2-04 no console: dicionário PT-BR do
// adendo Design/UX (sha256 9ec27ff2…), fallback "Outro" sem vazar slug,
// formatadores sem fuso do navegador, literais de erro/estado e flag
// p4_2_04_turnos no serviço reativo de flags.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const consoleRoot = join(here, '..', '..');
const helperPath = join(consoleRoot, 'app', 'utils', 'nexus-p42-04.js');
const servicePath = join(consoleRoot, 'app', 'services', 'nexus-p4209-flags.js');

const helperSource = readFileSync(helperPath, 'utf8');
const serviceJs = readFileSync(servicePath, 'utf8');
const h = await import(`data:text/javascript;base64,${Buffer.from(helperSource, 'utf8').toString('base64')}`);

test('título, subtítulo e seções são os literais do adendo', () => {
    assert.equal(h.P4204_BFF_BASE, '/api/v1/expedicao/turnos');
    assert.equal(h.CONTRATO_P4204, 'p4204-v1');
    assert.equal(h.LIMITE_AUDITORIA_MIN, 1);
    assert.equal(h.LIMITE_AUDITORIA_MAX, 200);
    assert.equal(h.LIMITE_AUDITORIA_PADRAO, 50);
    assert.equal(h.TITULO_TELA, 'Turnos e horas');
    assert.equal(h.SUBTITULO_TELA, 'Escalas, turnos, intervalos e horas trabalhadas da equipe.');
    assert.deepEqual(Object.keys(h.DICIONARIO_P4204.secoes), ['turnos', 'horas', 'intervalos', 'escala', 'alteracoes']);
    assert.equal(h.DICIONARIO_P4204.secoes.turnos, 'Turnos');
    assert.equal(h.DICIONARIO_P4204.secoes.horas, 'Horas de serviço');
    assert.equal(h.DICIONARIO_P4204.secoes.intervalos, 'Intervalos');
    assert.equal(h.DICIONARIO_P4204.secoes.escala, 'Escala');
    assert.equal(h.DICIONARIO_P4204.secoes.alteracoes, 'Alterações recentes');
    assert.ok(hSourceHas('Turnos/Equipe') === false, 'nome de trabalho não pode ser rótulo');
});

function hSourceHas(termo) {
    return helperSource.includes(termo);
}

test('status do turno: canônicos + aliases v3/Fleet-Ops; desconhecido → Outro', () => {
    assert.equal(h.rotuloStatusTurno('agendado'), 'Agendado');
    assert.equal(h.rotuloStatusTurno('upcoming'), 'Agendado');
    assert.equal(h.rotuloStatusTurno('scheduled'), 'Agendado');
    assert.equal(h.rotuloStatusTurno('em_andamento'), 'Em andamento');
    assert.equal(h.rotuloStatusTurno('on_shift'), 'Em andamento');
    assert.equal(h.rotuloStatusTurno('in_progress'), 'Em andamento');
    assert.equal(h.rotuloStatusTurno('concluido'), 'Concluído');
    assert.equal(h.rotuloStatusTurno('done'), 'Concluído');
    assert.equal(h.rotuloStatusTurno('completed'), 'Concluído');
    assert.equal(h.rotuloStatusTurno('cancelado'), 'Cancelado');
    assert.equal(h.rotuloStatusTurno('cancelled'), 'Cancelado');
    assert.equal(h.rotuloStatusTurno('canceled'), 'Cancelado');
    assert.equal(h.rotuloStatusTurno('novo_estado'), 'Outro');
    assert.equal(h.rotuloStatusTurno(null), 'Outro');
    assert.equal(h.rotuloStatusTurno({ toString: () => 'x' }), 'Outro');
});

test('intervalo, pedidos, recorrência, escala e auditoria humanizados', () => {
    assert.equal(h.rotuloStatusIntervalo('aberto'), 'Em andamento');
    assert.equal(h.rotuloStatusIntervalo('encerrado'), 'Encerrado');
    assert.equal(h.rotuloStatusIntervalo('x'), 'Outro');
    assert.equal(h.rotuloOrigemIntervalo('app'), 'Aplicativo do motorista');
    assert.equal(h.rotuloOrigemIntervalo('console'), 'Console');
    assert.equal(h.rotuloOrigemIntervalo('outro'), 'Outro');

    assert.equal(h.rotuloStatusPedido('pendente'), 'Pendente');
    assert.equal(h.rotuloStatusPedido('aprovado'), 'Aprovado');
    assert.equal(h.rotuloStatusPedido('recusado'), 'Recusado');
    assert.equal(h.rotuloStatusPedido('cancelado'), 'Cancelado');
    assert.equal(h.rotuloStatusPedido('desconhecido'), 'Outro');

    assert.equal(h.rotuloRecorrencia('diaria'), 'Diária');
    assert.equal(h.rotuloRecorrencia('semanal'), 'Semanal');
    assert.equal(h.rotuloRecorrencia('mensal'), 'Mensal');
    assert.equal(h.rotuloStatusEscala('rascunho'), 'Rascunho');
    assert.equal(h.rotuloStatusEscala('ativa'), 'Ativa');
    assert.equal(h.rotuloStatusEscala('arquivada'), 'Arquivada');

    for (const acao of [
        'turno.criado',
        'turno.atualizado',
        'turno.cancelado',
        'turno.excluido',
        'intervalo.iniciado',
        'intervalo.encerrado',
        'escala.recorrente_criada',
        'escala.horarios_aprovados',
        'escala.horarios_recusados',
        'escala.afastamento_solicitado',
        'escala.afastamento_aprovado',
        'escala.afastamento_recusado',
        'escala.afastamento_cancelado',
    ]) {
        assert.notEqual(h.rotuloAcaoAuditoria(acao), 'Outro', acao);
        assert.notEqual(h.rotuloAcaoAuditoria(acao), acao, acao);
    }
    assert.equal(h.rotuloAcaoAuditoria('turno.criado'), 'Turno criado');
    assert.equal(h.rotuloAcaoAuditoria('modulo.novo'), 'Outro');
    assert.equal(h.rotuloAtorAuditoria('usuario'), 'Usuário');
    assert.equal(h.rotuloAtorAuditoria('api_key'), 'Chave de API da organização');
    assert.equal(h.rotuloAtorAuditoria('motorista'), 'Aplicativo do motorista');
    assert.equal(h.rotuloAtorAuditoria('app'), 'Aplicativo do motorista');
    assert.equal(h.rotuloAtorAuditoria('sistema'), 'Sistema');
    assert.equal(h.rotuloAtorAuditoria('x'), 'Outro');
    assert.equal(h.rotuloEventoPush('driver.shift_changed'), 'Turno alterado');
    assert.equal(h.rotuloEventoPush('driver.shift_alert', 'break_due'), 'Intervalo próximo do limite');
    assert.equal(h.rotuloEventoPush('driver.shift_alert', 'limit_reached'), 'Limite atingido');
    assert.equal(h.rotuloEventoPush('shift_starting'), 'Turno começando');
    assert.equal(h.rotuloDetalheAlerta('break'), 'Intervalo');
    assert.equal(h.rotuloDetalheAlerta('day'), 'Direção do dia');
    assert.equal(h.rotuloDetalheAlerta('duty'), 'Jornada');
});

test('horas: regra, sem regra, situação e blocos literais', () => {
    assert.equal(h.rotuloRegraJornada('eu'), 'União Europeia (CE 561/2006)');
    assert.equal(h.rotuloRegraJornada('us_fmcsa'), 'Estados Unidos (FMCSA)');
    assert.equal(h.rotuloRegraJornada(null), 'Nenhuma regra de jornada configurada para esta organização.');
    assert.equal(h.rotuloRegraJornada(undefined), 'Nenhuma regra de jornada configurada para esta organização.');
    assert.equal(h.rotuloSituacaoJornada('em_dia'), 'Em dia');
    assert.equal(h.rotuloSituacaoJornada('proximo_limite'), 'Próximo do limite');
    assert.equal(h.rotuloSituacaoJornada('limite_atingido'), 'Limite atingido');
    assert.equal(h.rotuloSituacaoJornada('sem_regra'), 'Sem regra configurada');
    assert.equal(h.rotuloSituacaoJornada('desconhecida'), 'Outro');
    assert.equal(h.SEM_REGRA_JORNADA, 'Nenhuma regra de jornada configurada para esta organização.');
    assert.match(h.NOTA_TACOGRAFO, /não é um tacógrafo/);
    assert.equal(h.BLOCOS_HORAS.break, 'Direção desde o último intervalo');
    assert.equal(h.BLOCOS_HORAS.day, 'Direção hoje');
    assert.equal(h.BLOCOS_HORAS.duty, 'Jornada em andamento');
    assert.equal(h.BLOCOS_HORAS.week_driving, 'Direção na semana');
    assert.equal(h.BLOCOS_HORAS.week_duty_8_days, 'Trabalho em 8 dias');
    assert.equal(h.BLOCOS_HORAS.fortnight, 'Direção na quinzena');
    assert.equal(h.BLOCOS_HORAS.last_rest, 'Último descanso');
    assert.equal(h.BLOCOS_HORAS.situacao, 'Situação da jornada');
    assert.equal(h.rotuloSegmentoJornada('driving'), 'Direção');
    assert.equal(h.rotuloSegmentoJornada('work'), 'Trabalho');
    assert.equal(h.rotuloSegmentoJornada('break'), 'Intervalo');
    assert.equal(h.rotuloSegmentoJornada('x'), 'Outro');
});

test('dias da semana e disponibilidade', () => {
    assert.deepEqual(h.DIAS_SEMANA_LONGO, [
        'Segunda-feira',
        'Terça-feira',
        'Quarta-feira',
        'Quinta-feira',
        'Sexta-feira',
        'Sábado',
        'Domingo',
    ]);
    assert.deepEqual(h.DIAS_SEMANA_CURTO, ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']);
    assert.equal(h.DIA_FOLGA, 'Folga');
    assert.equal(h.DIA_SEM_DEFINICAO, '—');
    assert.equal(h.ROTULO_LEITOR_SEM_HORARIO, 'Sem horário definido');
});

test('estados, vazios, erros e S-12 com literais do adendo', () => {
    assert.equal(h.CARREGANDO.turnos, 'Carregando turnos…');
    assert.equal(h.CARREGANDO.horas, 'Carregando horas…');
    assert.equal(h.CARREGANDO.escala, 'Carregando escala…');
    assert.equal(h.CARREGANDO.alteracoes, 'Carregando alterações recentes…');
    assert.equal(h.VAZIOS.semana, 'Nenhum turno agendado para esta semana.');
    assert.equal(h.VAZIOS.intervalos, 'Nenhum intervalo registrado neste período.');
    assert.equal(h.VAZIOS.disponibilidade, 'Nenhum horário definido para esta semana.');
    assert.equal(h.VAZIOS.afastamentos, 'Nenhum afastamento ou exceção registrado.');
    assert.equal(h.VAZIOS.sem_motorista, 'Selecione um motorista para ver turnos, horas e escala.');

    assert.equal(h.S12_TITULO, 'Este recurso não está ativado para esta organização');
    assert.equal(h.S12_DESCRICAO, 'Fale com o administrador da sua organização para ativar este recurso.');
    assert.equal(h.AVISO_SOMENTE_LEITURA, 'Você tem acesso de leitura. Só um gestor pode alterar turnos, intervalos e escala.');

    assert.equal(h.mensagemErro(403, { contexto: 'leitura' }), 'Você não tem permissão para ver os turnos e horas.');
    assert.equal(
        h.mensagemErro(403, { contexto: 'acao' }),
        'Você não tem permissão para alterar turnos e escala. Peça a um gestor da sua organização.',
    );
    assert.equal(h.mensagemErro(404, { codigo: 'modulo_desativado' }), h.S12_TITULO);
    assert.equal(h.mensagemErro(404, { recurso: 'motorista' }), 'Motorista não encontrado.');
    assert.equal(h.mensagemErro(404, { recurso: 'turno' }), 'Turno não encontrado.');
    assert.equal(h.mensagemErro(404, { recurso: 'pedido' }), 'Pedido não encontrado.');
    assert.equal(h.mensagemErro(409, { contexto: 'acao' }), 'O turno mudou enquanto você editava. Recarregue antes de tentar novamente.');
    assert.equal(h.mensagemErro(409, { contexto: 'escala' }), 'Este pedido mudou enquanto você editava. Recarregue antes de tentar novamente.');
    assert.equal(h.mensagemErro(422), 'Não foi possível salvar. Corrija os campos destacados.');
    assert.equal(h.mensagemErro(429), 'Muitas tentativas. Aguarde um momento e tente novamente.');
    assert.equal(h.mensagemErro(429, { retryAfterSec: 17 }), 'Muitas tentativas. Aguarde um momento e tente novamente. Tentar novamente em 17 s');
    assert.equal(h.mensagemErro(503), 'Não foi possível concluir a ação agora. Tente novamente em instantes.');
    assert.equal(h.mensagemErro(500, { contexto: 'acao' }), 'Não foi possível salvar. Tente novamente.');
    assert.equal(h.mensagemErroCarga('turnos'), 'Não foi possível carregar os turnos.');
    assert.equal(h.mensagemErroCarga('horas'), 'Não foi possível carregar as horas.');
    assert.equal(h.mensagemErroCarga('escala'), 'Não foi possível carregar a escala.');
    assert.equal(h.mensagemErroCarga('alteracoes'), 'Não foi possível carregar as alterações recentes.');
});

test('confirmações, sucessos e ajuda do intervalo são literais do adendo', () => {
    assert.equal(h.CONFIRMACOES.iniciarIntervalo('Ana'), 'Iniciar intervalo para Ana?');
    assert.equal(h.CONFIRMACOES.encerrarIntervalo('Ana'), 'Encerrar intervalo de Ana?');
    assert.equal(h.CONFIRMACOES.excluirTurno, 'Excluir turno?');
    assert.equal(h.CONFIRMACOES.excluirTurnoCorpo, 'Tem certeza de que deseja excluir este turno? Esta ação não pode ser desfeita.');
    assert.equal(h.CONFIRMACOES.recusarHorarios, 'Recusar estes horários?');
    assert.equal(h.CONFIRMACOES.aprovarAfastamento, 'Aprovar afastamento?');
    assert.equal(h.CONFIRMACOES.recusarAfastamento, 'Recusar afastamento?');
    assert.equal(h.CONFIRMACOES.excluirExcecao, 'Excluir exceção?');
    assert.equal(h.SUCESSOS.turnoCriado, 'Turno criado.');
    assert.equal(h.SUCESSOS.turnoAtualizado, 'Turno atualizado.');
    assert.equal(h.SUCESSOS.turnoExcluido, 'Turno excluído.');
    assert.equal(h.SUCESSOS.escalaCriada, 'Escala recorrente criada.');
    assert.equal(h.SUCESSOS.intervaloIniciado, 'Intervalo iniciado.');
    assert.equal(h.SUCESSOS.intervaloEncerrado, 'Intervalo encerrado.');
    assert.equal(h.SUCESSOS.horariosAprovados, 'Horários aprovados.');
    assert.equal(h.SUCESSOS.horariosRecusados, 'Horários recusados.');
    assert.equal(h.AJUDA_INICIAR_INTERVALO, 'O motorista continua online e compartilhando a localização, mas não recebe novos pedidos enquanto o intervalo estiver aberto.');
    assert.equal(h.AJUDA_ENCERRAR_INTERVALO, 'O motorista volta a ficar disponível para novos pedidos.');
    assert.equal(h.TEXTO_PEDIDO_HORARIOS, 'O motorista pediu estes horários pelo aplicativo do motorista. Aprove para que passem a ser os horários planejados, ou recuse para manter os horários atuais.');
    assert.equal(h.TEXTO_PEDIDO_RECUSADO, 'Você recusou os horários que o motorista pediu por último.');
});

test('formatadores: sem fuso do navegador; ausente → Não informado; duração só formatação', () => {
    assert.equal(h.formatarData('2027-01-06'), '06/01/2027');
    assert.equal(h.formatarData('2027-01-06T23:30:00-03:00'), '06/01/2027');
    assert.equal(h.formatarData('06/01/2027'), 'Não informado');
    assert.equal(h.formatarData('2027-13-01'), 'Não informado');
    assert.equal(h.formatarData(null), 'Não informado');
    assert.equal(h.formatarHora('08:00'), '08:00');
    assert.equal(h.formatarHora('17:30:45'), '17:30');
    assert.equal(h.formatarHora('25:00'), 'Não informado');
    assert.equal(h.formatarHora(undefined), 'Não informado');
    assert.equal(h.formatarInstante('2027-01-06T08:05:00-03:00'), '06/01/2027 08:05');
    assert.equal(h.formatarInstante('2027-01-06T08:05:00-03:00', 'horário de Brasília'), '06/01/2027 08:05 (horário de Brasília)');
    assert.equal(h.formatarInstante(null), 'Não informado');
    assert.equal(h.formatarDuracao(0), '0 min');
    assert.equal(h.formatarDuracao(2700), '45 min');
    assert.equal(h.formatarDuracao(5400), '1h 30min');
    assert.equal(h.formatarDuracao(28800), '8h 0min');
    assert.equal(h.formatarDuracao(-1), 'Não informado');
    assert.equal(h.formatarFaixaHorario({ inicio: '08:00', fim: '17:00' }), '08:00–17:00');
    assert.equal(h.formatarFaixaHorario('09:00', '18:00'), '09:00–18:00');
    assert.equal(h.formatarFaixaHorario(null, '18:00'), 'Não informado');
});

test('dicionário visível não contém termos proibidos do adendo', () => {
    const visiveis = [];
    const coletar = (valor) => {
        if (typeof valor === 'string') {
            if (!valor.includes(' ')) visiveis.push(valor);
            else visiveis.push(valor);
        } else if (typeof valor === 'function') {
            // confirmações dinâmicas: testa com nome sintético
            visiveis.push(String(valor('Motorista Sintético')));
        } else if (valor && typeof valor === 'object') {
            for (const [k, v] of Object.entries(valor)) {
                if (k === 'statusTurno') continue; // as chaves são códigos internos, não texto visível
                if (['statusIntervalo', 'origemIntervalo', 'regrasJornada', 'situacaoJornada', 'segmentoJornada', 'statusPedido', 'recorrencia', 'statusEscala', 'acoesAuditoria', 'atoresAuditoria', 'tiposEventoPush', 'detalhesAlerta', 'detalheLimite'].includes(k)) {
                    visiveis.push(...Object.values(v));
                } else {
                    coletar(v);
                }
            }
        }
    };
    coletar(h.DICIONARIO_P4204);
    for (const texto of [
        h.TITULO_TELA,
        h.SUBTITULO_TELA,
        h.AVISO_SOMENTE_LEITURA,
        h.NOTA_TACOGRAFO,
        h.AJUDA_INICIAR_INTERVALO,
        h.AJUDA_ENCERRAR_INTERVALO,
        h.TEXTO_PEDIDO_HORARIOS,
        h.TEXTO_PEDIDO_RECUSADO,
        h.S12_TITULO,
        h.S12_DESCRICAO,
        h.SEM_REGRA_JORNADA,
        h.ERRO_LEITURA_403,
        h.ERRO_ESCRITA_403,
        h.ERRO_409_TURNO,
        h.ERRO_409_PEDIDO,
        h.ERRO_422_GERAL,
        h.ERRO_429,
        h.ERRO_503,
        h.ERRO_SALVAR,
        h.TEXTO_AUDITORIA_SOMENTE_LEITURA,
        ...Object.values(h.SUCESSOS),
        ...Object.values(h.CARREGANDO),
        ...Object.values(h.VAZIOS),
        ...Object.values(h.ERROS_CARGA),
        ...Object.values(h.BLOCOS_HORAS),
        ...h.DIAS_SEMANA_LONGO,
        ...h.DIAS_SEMANA_CURTO,
    ]) {
        visiveis.push(texto);
    }
    for (const texto of visiveis) {
        const proibidos = h.encontrarTextosProibidos(texto);
        assert.deepEqual(proibidos, [], `texto visível com termo proibido: ${texto} → ${proibidos.join(', ')}`);
        assert.ok(!/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i.test(texto), `UUID em texto visível: ${texto}`);
        assert.ok(!/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(texto), `ISO-8601 em texto visível: ${texto}`);
        assert.ok(!/P4\.2-|p4204-v1|L10/.test(texto), `referência interna em texto visível: ${texto}`);
    }
});

test('cliente same-origin: caminho fechado, query determinística e CSRF/Idempotency-Key', async () => {
    assert.equal(h.caminhoTurnosP4204('/api/v1/expedicao/turnos'), '/api/v1/expedicao/turnos');
    assert.equal(h.caminhoTurnosP4204('/api/v1/expedicao/turnos/intervalos/abc'), '/api/v1/expedicao/turnos/intervalos/abc');
    assert.equal(h.caminhoTurnosP4204('/api/v1/expedicao/turnos/../outra'), null);
    assert.equal(h.caminhoTurnosP4204('https://evil.invalid/api/v1/expedicao/turnos'), null);
    assert.equal(h.caminhoTurnosP4204('/api/v1/expedicao/rastreio'), null);
    assert.equal(h.caminhoTurnosP4204('/api/v1/expedicao/turnos?x=1'), null);
    assert.equal(h.caminhoTurnosP4204('/api/v1/expedicao/turnos//x'), null);
    assert.equal(h.montarQueryP4204({ limite: 50, de: '2027-01-01', motorista: null, ate: '2027-01-07' }), '?ate=2027-01-07&de=2027-01-01&limite=50');

    const original = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url, opts = {}) => {
        calls.push({ url, opts });
        return {
            ok: true,
            status: 201,
            headers: { get: () => null },
            json: async () => ({ data: { id: 'turno-1' } }),
        };
    };
    try {
        const r = await h.requisitarP4204('/api/v1/expedicao/turnos', {
            method: 'POST',
            body: { motorista_id: 'm1', inicio_em: '2027-01-06T11:00:00Z', fim_em: '2027-01-06T20:00:00Z' },
            ctx: { csrf_token: 'csrf-sintetico' },
            idempotencyKey: 'chave-sintetica-0001',
        });
        assert.equal(r.data.id, 'turno-1');
        assert.equal(r.status, 201);
        assert.equal(calls.length, 1);
        const { url, opts } = calls[0];
        assert.equal(url, '/api/v1/expedicao/turnos');
        assert.equal(opts.method, 'POST');
        assert.equal(opts.credentials, 'same-origin');
        assert.equal(opts.cache, 'no-store');
        assert.equal(opts.headers['Content-Type'], 'application/json');
        assert.equal(opts.headers.Accept, 'application/json');
        assert.equal(opts.headers['X-CSRF-Token'], 'csrf-sintetico');
        assert.equal(opts.headers['Idempotency-Key'], 'chave-sintetica-0001');
        assert.deepEqual(JSON.parse(opts.body), { motorista_id: 'm1', inicio_em: '2027-01-06T11:00:00Z', fim_em: '2027-01-06T20:00:00Z' });

        await h.requisitarP4204('/api/v1/expedicao/turnos', { method: 'GET', query: { de: '2027-01-01', ate: '2027-01-07' } });
        const get = calls[1];
        assert.equal(get.url, '/api/v1/expedicao/turnos?ate=2027-01-07&de=2027-01-01');
        assert.equal(get.opts.body, undefined);
        assert.equal(get.opts.headers['Idempotency-Key'], undefined);
        assert.equal(get.opts.headers['Content-Type'], undefined);

        globalThis.fetch = async () => ({ ok: true, status: 204, headers: { get: () => null } });
        const del = await h.requisitarP4204('/api/v1/expedicao/turnos/ausencias/a1', { method: 'DELETE', ctx: { csrf_token: 'csrf-sintetico' } });
        assert.equal(del.data, null);
        assert.equal(del.status, 204);
    } finally {
        globalThis.fetch = original;
    }
});

test('cliente: erros viram ErroP4204 com literal PT-BR, Retry-After e erros por campo', async () => {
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
            (e) => e instanceof h.ErroP4204 && e.status === 429 && e.retryAfterSec === 17 && e.mensagem === undefined && e.message === 'Muitas tentativas. Aguarde um momento e tente novamente. Tentar novamente em 17 s',
        );

        globalThis.fetch = async () => ({
            ok: false,
            status: 404,
            headers: { get: () => null },
            json: async () => ({ error: 'Not found', codigo: 'modulo_desativado' }),
        });
        await assert.rejects(
            () => h.requisitarP4204('/api/v1/expedicao/turnos', { method: 'GET' }),
            (e) => e.message === 'Este recurso não está ativado para esta organização' && e.codigo === 'modulo_desativado',
        );

        globalThis.fetch = async () => ({
            ok: false,
            status: 422,
            headers: { get: () => null },
            json: async () => ({ error: 'Unprocessable', codigo: 'payload_invalido', erros: { inicio_em: 'obrigatorio' } }),
        });
        await assert.rejects(
            () => h.requisitarP4204('/api/v1/expedicao/turnos', { method: 'POST', body: {} }),
            (e) => e.status === 422 && e.codigo === 'payload_invalido' && e.message === 'Não foi possível salvar. Corrija os campos destacados.' && e.erros.inicio_em === 'obrigatorio',
        );

        globalThis.fetch = async () => ({ ok: false, status: 403, headers: { get: () => null }, json: async () => ({ error: 'Forbidden', codigo: 'forbidden_role' }) });
        await assert.rejects(
            () => h.requisitarP4204('/api/v1/expedicao/turnos', { method: 'GET', contexto: 'leitura' }),
            (e) => e.message === 'Você não tem permissão para ver os turnos e horas.',
        );
        await assert.rejects(
            () => h.requisitarP4204('/api/v1/expedicao/turnos', { method: 'POST', body: {} }),
            (e) => e.message === 'Você não tem permissão para alterar turnos e escala. Peça a um gestor da sua organização.',
        );

        globalThis.fetch = async () => {
            throw new Error('rede');
        };
        await assert.rejects(
            () => h.requisitarP4204('/api/v1/expedicao/turnos', { method: 'POST', body: {} }),
            (e) => e.status === 0 && e.message === 'Não foi possível salvar. Tente novamente.',
        );
    } finally {
        globalThis.fetch = original;
    }
});

test('serviço reativo de flags acompanha p4_2_04_turnos (default false)', () => {
    assert.ok(serviceJs.includes("FLAG_TURNOS = 'p4_2_04_turnos'"));
    assert.ok(serviceJs.includes('@tracked turnosAtivo = false'));
    assert.ok(serviceJs.includes('flag === FLAG_TURNOS'));
    assert.ok(serviceJs.includes('turnosAtivo = Boolean(turnos?.habilitada)'));
    // serviço continua sem segredo e usando only same-origin
    assert.ok(!/localStorage|sessionStorage|Authorization|Bearer /.test(serviceJs));
});
