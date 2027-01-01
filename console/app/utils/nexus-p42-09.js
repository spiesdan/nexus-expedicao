/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 UI — Configurações/Análises). */
/**
 * Cliente, normalizadores e catálogo de apresentação da P4.2-09 (contrato `p4209-v1`).
 * Fala SOMENTE same-origin, pelo BFF do console e pelo contexto do console.
 * Nenhum segredo é lido, guardado ou exibido: `provedores` mostra apenas
 * `segredo_configurado` booleano devolvido pelo servidor.
 */

// PONTO ÚNICO do base URL do proxy P4.2-09 no BFF (`spiesdan/nexus` feat/p4-2-09-bff):
// as 9 rotas ficam sob /api/v1/expedicao-bff, o mesmo prefixo do BFF P4.1.
// Trocar SÓ esta constante (e o mock das capturas) se o path mudar.
export const P4209_BFF_BASE = '/api/v1/expedicao-bff';
export const CONSOLE_CONTEXT_URL = '/api/v1/expedicao/console/context';
export const CONTRATO_P4209 = 'p4209-v1';
export const LIMITE_AUDITORIA_MIN = 1;
export const LIMITE_AUDITORIA_MAX = 200;
export const LIMITE_AUDITORIA_PADRAO = 50;

const ROTULOS_OPCOES = {
    mapa: {
        provedor: {
            openstreetmap: 'OpenStreetMap',
            openfreemap: 'OpenFreeMap',
            google: 'Google Maps',
            interno: 'Interno (serviço próprio)',
        },
        geocodificador: {
            osm: 'OpenStreetMap',
            google: 'Google',
            interno: 'Interno',
            desligado: 'Desligado',
        },
    },
    push: {
        provedor: { desligado: 'Desligado', fcm: 'Firebase Cloud Messaging (FCM)', apns: 'Apple Push Notification service (APNs)' },
        prioridade: { normal: 'Normal', alta: 'Alta' },
    },
    routing: {
        motor: { valhalla: 'Valhalla', vroom: 'VROOM', osrm: 'OSRM', google: 'Google', interno: 'Interno' },
    },
    dispatch: {
        modo: { manual: 'Manual', automatico: 'Automático' },
    },
    expedicao: {
        tipo_transporte_padrao: { carro: 'Carro', moto: 'Moto', van: 'Van', caminhao: 'Caminhão', bicicleta: 'Bicicleta' },
    },
    notificacoes: {
        eventos: {
            pedido_publicado: 'Pedido publicado',
            pedido_despachado: 'Pedido despachado',
            entrega_concluida: 'Entrega concluída',
            tentativa_falha: 'Falha na tentativa de entrega',
            atraso: 'Atraso',
        },
    },
    custom_fields: {
        tipos_permitidos: {
            texto: 'Texto',
            numero: 'Número',
            data: 'Data',
            booleano: 'Sim/Não',
            selecao: 'Seleção',
        },
    },
};

/**
 * Catálogo de apresentação (dicionário PT-BR do adendo de Design/UX P4.2-09)
 * espelhando o catálogo fechado do contrato `p4209-v1`. Limites e validações
 * são do servidor; a UI só apresenta rótulos, faixas e ajuda humanos.
 */
export const CATEGORIAS_P4209 = [
    {
        chave: 'mapa',
        rotulo: 'Mapa',
        descricao: 'Provedor de mapas, endereço dos blocos e cálculo de distância.',
        campos: [
            { chave: 'provedor', rotulo: 'Provedor de mapas', tipo: 'enum' },
            { chave: 'tiles_url', rotulo: 'Endereço dos blocos do mapa (URL)', tipo: 'url', placeholder: 'https://…', ajuda: 'http/https. Não inclua usuário, senha nem token na URL.' },
            { chave: 'geocodificador', rotulo: 'Geocodificador', tipo: 'enum' },
            { chave: 'exibir_precisao', rotulo: 'Exibir precisão do endereço', tipo: 'bool' },
            { chave: 'distancia_max_km', rotulo: 'Distância máxima de busca (km)', tipo: 'int', sufixo: 'km', ajuda: '1 a 2000 · padrão 500' },
        ],
    },
    {
        chave: 'notificacoes',
        rotulo: 'Notificações',
        descricao: 'Canais e eventos que geram aviso para a organização.',
        campos: [
            { chave: 'email_ativo', rotulo: 'Avisos por e-mail', tipo: 'bool' },
            { chave: 'sms_ativo', rotulo: 'Avisos por SMS', tipo: 'bool' },
            { chave: 'push_ativo', rotulo: 'Avisos por notificação push', tipo: 'bool' },
            { chave: 'resumo_diario', rotulo: 'Resumo diário', tipo: 'bool' },
            { chave: 'eventos', rotulo: 'Eventos que geram aviso', tipo: 'lista' },
        ],
    },
    {
        chave: 'push',
        rotulo: 'Notificações push',
        descricao: 'Serviço e comportamento das notificações push.',
        campos: [
            { chave: 'provedor', rotulo: 'Serviço de notificações push', tipo: 'enum' },
            { chave: 'prioridade', rotulo: 'Prioridade', tipo: 'enum' },
            { chave: 'som', rotulo: 'Som da notificação', tipo: 'bool' },
            { chave: 'silencio_inicio', rotulo: 'Início do horário de silêncio', tipo: 'hora', placeholder: 'HH:MM', ajuda: 'HH:MM (00:00 a 23:59)' },
            { chave: 'silencio_fim', rotulo: 'Fim do horário de silêncio', tipo: 'hora', placeholder: 'HH:MM', ajuda: 'HH:MM (00:00 a 23:59)' },
        ],
    },
    {
        chave: 'routing',
        rotulo: 'Roteirização',
        descricao: 'Motor de rotas e parâmetros de cálculo.',
        campos: [
            { chave: 'motor', rotulo: 'Motor de roteirização', tipo: 'enum' },
            { chave: 'velocidade_media_kmh', rotulo: 'Velocidade média (km/h)', tipo: 'int', sufixo: 'km/h', ajuda: '5 a 120 · padrão 40' },
            { chave: 'considerar_trafego', rotulo: 'Considerar trânsito', tipo: 'bool' },
            { chave: 'max_paradas', rotulo: 'Máximo de paradas por rota', tipo: 'int', ajuda: '1 a 200 · padrão 50' },
        ],
    },
    {
        chave: 'dispatch',
        rotulo: 'Despacho',
        descricao: 'Modo de despacho, tentativas e tempo limite.',
        campos: [
            { chave: 'modo', rotulo: 'Modo de despacho', tipo: 'enum' },
            { chave: 'tentativas_maximas', rotulo: 'Máximo de tentativas', tipo: 'int', ajuda: '1 a 10 · padrão 3' },
            { chave: 'timeout_s', rotulo: 'Tempo limite por tentativa (segundos)', tipo: 'int', sufixo: 's', ajuda: '30 a 3600 · padrão 300' },
            { chave: 'raio_busca_km', rotulo: 'Raio de busca do motorista (km)', tipo: 'int', sufixo: 'km', ajuda: '1 a 500 · padrão 50' },
        ],
    },
    {
        chave: 'orchestrator',
        rotulo: 'Orquestrador',
        descricao: 'Execução periódica de despacho e janelas dos motoristas.',
        campos: [
            { chave: 'habilitado', rotulo: 'Orquestrador habilitado', tipo: 'bool' },
            { chave: 'intervalo_min', rotulo: 'Intervalo entre ciclos (minutos)', tipo: 'int', sufixo: 'min', ajuda: '5 a 1440 · padrão 15' },
            { chave: 'lote_max', rotulo: 'Máximo de pedidos por lote', tipo: 'int', ajuda: '1 a 200 · padrão 25' },
            { chave: 'respeitar_janela_motorista', rotulo: 'Respeitar a janela do motorista', tipo: 'bool' },
        ],
    },
    {
        chave: 'custom_fields',
        rotulo: 'Campos personalizados',
        descricao: 'Campos adicionais e tipos permitidos.',
        campos: [
            { chave: 'habilitado', rotulo: 'Campos personalizados habilitados', tipo: 'bool' },
            { chave: 'max_campos', rotulo: 'Máximo de campos personalizados', tipo: 'int', ajuda: '0 a 50 · padrão 0' },
            { chave: 'tipos_permitidos', rotulo: 'Tipos de campo permitidos', tipo: 'lista' },
            {
                chave: 'pii_permitida',
                rotulo: 'Permitir dados pessoais nos campos personalizados',
                tipo: 'bool',
                ajuda: 'Dados pessoais exigem base legal e política de privacidade aprovadas pela organização.',
            },
        ],
    },
    {
        chave: 'retencao',
        rotulo: 'Retenção de dados',
        descricao: 'Prazos declarados como política de retenção. Alterar estes valores não apaga nem expurga dados automaticamente.',
        campos: [
            { chave: 'posicao_dias', rotulo: 'Posições de veículos (dias)', tipo: 'int', sufixo: 'dias', ajuda: '90 a 3650 · padrão 90' },
            { chave: 'credencial_dias', rotulo: 'Credenciais (dias)', tipo: 'int', sufixo: 'dias', ajuda: '30 a 3650 · padrão 30' },
            { chave: 'ip_dias', rotulo: 'Endereços IP (dias)', tipo: 'int', sufixo: 'dias', ajuda: '90 a 3650 · padrão 90' },
            { chave: 'idempotencia_dias', rotulo: 'Chaves de idempotência (dias)', tipo: 'int', sufixo: 'dias', ajuda: '7 a 365 · padrão 7' },
            { chave: 'uploads_dias', rotulo: 'Arquivos enviados (dias)', tipo: 'int', sufixo: 'dias', ajuda: '1 a 365 · padrão 30' },
        ],
    },
    {
        chave: 'provedores',
        rotulo: 'Provedores',
        descricao: 'Ativação dos provedores. Os segredos ficam somente no ambiente do servidor; aqui mostramos apenas se estão configurados.',
        campos: [
            { chave: 'google_maps_ativo', rotulo: 'Google Maps', tipo: 'bool' },
            { chave: 'fcm_ativo', rotulo: 'Firebase Cloud Messaging (FCM)', tipo: 'bool' },
            { chave: 'apns_ativo', rotulo: 'Apple Push Notification service (APNs)', tipo: 'bool' },
            { chave: 'whatsapp_ativo', rotulo: 'WhatsApp', tipo: 'bool' },
            { chave: 'smtp_ativo', rotulo: 'SMTP', tipo: 'bool' },
        ],
    },
    {
        chave: 'expedicao',
        rotulo: 'Parâmetros da Expedição',
        descricao: 'Ajustes gerais da operação da Expedição.',
        campos: [
            { chave: 'limite_selecao', rotulo: 'Limite de seleção de pedidos', tipo: 'int', ajuda: '1 a 200 · padrão 200' },
            { chave: 'tipo_transporte_padrao', rotulo: 'Tipo de transporte padrão', tipo: 'enum' },
            { chave: 'exigir_confirmacao_motorista', rotulo: 'Exigir confirmação do motorista', tipo: 'bool' },
            { chave: 'fuso_horario', rotulo: 'Fuso horário', tipo: 'fuso', placeholder: 'America/Sao_Paulo', ajuda: 'Identificador IANA (ex.: America/Sao_Paulo)' },
        ],
    },
];

const META_POR_CATEGORIA = Object.fromEntries(CATEGORIAS_P4209.map((c) => [c.chave, c]));

export function metaCategoria(chave) {
    return META_POR_CATEGORIA[chave] ?? null;
}

export function metaCampo(chaveCategoria, chaveCampo) {
    return META_POR_CATEGORIA[chaveCategoria]?.campos.find((c) => c.chave === chaveCampo) ?? null;
}

export function rotuloCategoria(chave) {
    return META_POR_CATEGORIA[chave]?.rotulo ?? 'Outro';
}

export function rotuloCampo(chaveCategoria, chaveCampo) {
    return metaCampo(chaveCategoria, chaveCampo)?.rotulo ?? 'Campo';
}

export function opcoesCampo(chaveCategoria, chaveCampo) {
    return ROTULOS_OPCOES[chaveCategoria]?.[chaveCampo] ?? {};
}

export function rotuloOpcao(chaveCategoria, chaveCampo, valor) {
    const especifico = opcoesCampo(chaveCategoria, chaveCampo);
    if (Object.prototype.hasOwnProperty.call(especifico, valor)) return especifico[valor];
    for (const categoria of CATEGORIAS_P4209) {
        const mapa = ROTULOS_OPCOES[categoria.chave]?.[chaveCampo];
        if (mapa && Object.prototype.hasOwnProperty.call(mapa, valor)) return mapa[valor];
    }
    return 'Outro';
}

export function opcoesDaChave(chaveCategoria, chaveCampo) {
    return Object.keys(opcoesCampo(chaveCategoria, chaveCampo));
}

export const FLAGS_P4209 = {
    p4_2_02_manutencao: { rotulo: 'Manutenção e inspeções', descricao: 'Ordens de serviço, inspeções e checklist de veículos.' },
    p4_2_03_combustivel: { rotulo: 'Combustível e despesas', descricao: 'Abastecimentos e despesas da frota.' },
    p4_2_04_turnos: { rotulo: 'Turnos e horas', descricao: 'Escalas, turnos e horas trabalhadas.' },
    p4_2_05_financeiro: { rotulo: 'Financeiro e caixa', descricao: 'Lançamentos financeiros e fechamento de caixa.' },
    p4_2_06_tarifas: { rotulo: 'Tarifas, cotações e cercas virtuais', descricao: 'Tabelas de tarifa, cotações e cercas geográficas.' },
    p4_2_07_chat: { rotulo: 'Conversa', descricao: 'Mensagens entre a operação e os motoristas.' },
    p4_2_08_rastreio: { rotulo: 'Rastreio e portal', descricao: 'Acompanhamento de cargas e página pública de rastreio.' },
    p4_2_09_relatorios_settings: { rotulo: 'Relatórios sob demanda', descricao: 'Libera as telas de Análises e Relatórios desta organização. Não altera as demais configurações.' },
    p4_2_10_telemetria: { rotulo: 'Telemetria', descricao: 'Posições e eventos enviados por dispositivos.' },
    p4_2_11_adjacentes: { rotulo: 'Recursos adjacentes', descricao: 'Integrações e recursos complementares.' },
};

export function rotuloFlag(flag) {
    return FLAGS_P4209[flag]?.rotulo ?? 'Módulo não nomeado';
}

export function descricaoFlag(flag) {
    return FLAGS_P4209[flag]?.descricao ?? '';
}

export function caminhoSeguro(url) {
    if (typeof url !== 'string' || !url.startsWith('/') || url.startsWith('//')) return null;
    if (url.includes('\\')) return null;
    for (let i = 0; i < url.length; i += 1) {
        if (url.charCodeAt(i) < 0x20) return null;
    }
    return url;
}

export class ErroP4209 extends Error {
    constructor(status, code, message, erros = null) {
        super(message);
        this.name = 'ErroP4209';
        this.status = status;
        this.code = code;
        this.erros = erros;
    }
}

export function erroNormalizado(erro) {
    return {
        status: Number(erro?.status) || 0,
        code: erro?.code ?? 'erro',
        message: erro?.message ?? 'Não foi possível concluir a operação.',
        erros: erro?.erros && typeof erro?.erros === 'object' ? erro.erros : null,
    };
}

function extrairErro(corpo, status) {
    const fonte = corpo && typeof corpo === 'object' ? corpo : {};
    const erro = fonte.error;
    const objeto = erro && typeof erro === 'object' ? erro : null;
    const code =
        objeto?.codigo ??
        objeto?.code ??
        fonte.codigo ??
        fonte.code ??
        (status === 403
            ? 'forbidden_role'
            : status === 404
              ? 'not_found'
              : status === 409
                ? 'state_conflict'
                : status === 422
                  ? 'validation_failed'
                  : status === 429
                    ? 'rate_limited'
                    : 'erro');
    const message = typeof erro === 'string' ? erro : (objeto?.message ?? objeto?.mensagem ?? fonte.message ?? null);
    const erros = fonte.erros ?? fonte.errors ?? objeto?.erros ?? objeto?.errors ?? null;
    return { code, message, erros: erros && typeof erros === 'object' ? erros : null };
}

function mensagemPeriodoValida(message) {
    if (typeof message === 'string' && /^(A data|O período|Parâmetros de período|Data inválida)/.test(message)) return message;
    return 'Período inválido. Revise as datas informadas.';
}

export function mensagemErro(status, code, message, erros) {
    if (status === 401) return 'Sua sessão expirou. Entre novamente para continuar.';
    if (status === 403) return 'Você não tem permissão para realizar esta ação. Peça a um gestor da sua organização.';
    if (status === 404) {
        if (code === 'modulo_desativado') return 'Este recurso não está ativado para esta organização.';
        return 'Recurso não encontrado.';
    }
    if (status === 409) return 'O registro mudou enquanto você editava. Recarregue antes de tentar novamente.';
    if (status === 429) return 'Muitas tentativas. Aguarde um momento e tente novamente.';
    if (status === 422) {
        if (code === 'periodo_muito_longo') return 'O período máximo é de 92 dias.';
        if (code === 'periodo_invalido') return mensagemPeriodoValida(message);
        if (code === 'configuracao_invalida' || code === 'chave_secreta_proibida' || code === 'payload_invalido') {
            return erros && Object.keys(erros).length > 0 ? 'Não foi possível salvar. Corrija os campos destacados.' : 'Revise os dados informados e tente novamente.';
        }
        return 'Revise os dados informados e tente novamente.';
    }
    if (status === 413) return 'Os dados enviados são muito grandes. Tente novamente.';
    if (status === 415 || status === 400) return 'Não foi possível enviar os dados. Tente novamente.';
    if (status >= 500 || status === 0) return 'Não foi possível falar com o servidor agora. Tente novamente em instantes.';
    return 'Não foi possível concluir a operação.';
}

export function mensagemErroConfig(status, code, message, erros) {
    if (status === 403) return 'Você não tem permissão para alterar configurações. Peça a um gestor da sua organização.';
    if (status === 404) return code === 'modulo_desativado' ? mensagemErro(status, code, message, erros) : 'Configurações não encontradas.';
    if (status === 422) {
        if (code === 'chave_secreta_proibida') return 'Segredos não são aceitos nas configurações. Configure-os no ambiente do servidor.';
        if (erros && Object.keys(erros).length > 0) return 'Não foi possível salvar. Corrija os campos destacados.';
        return 'Não foi possível salvar. Revise os dados informados.';
    }
    return mensagemErro(status, code, message, erros);
}

export function mensagemErroFlag(status, code, message, erros) {
    if (status === 403) return 'Você não tem permissão para alterar módulos. Peça a um gestor da sua organização.';
    if (status === 404) return 'Módulo não encontrado.';
    if (status === 409) return 'O módulo mudou enquanto você editava. Recarregue a lista.';
    if (status === 422) return 'Não foi possível salvar a alteração do módulo. Tente novamente.';
    return mensagemErro(status, code, message, erros);
}

export function mensagemErroRelatorio(status, code, message, erros) {
    if (status === 403) return 'Você não tem permissão para ver este relatório.';
    if (status === 404) return code === 'modulo_desativado' ? 'Este recurso não está ativado para esta organização.' : 'Relatório não encontrado.';
    return mensagemErro(status, code, message, erros);
}

export function mensagemErroCampo(categoria, campo, mensagemServidor) {
    const meta = metaCampo(categoria, campo);
    const msg = String(mensagemServidor ?? '');
    if (/segredo|senha|secret|credencial/i.test(campo) && !meta) {
        return 'Segredos não são aceitos aqui; configure-os no ambiente do servidor.';
    }
    if (/Segredos\/credenciais|não são aceitos/i.test(msg) && /segredo|credencial/i.test(msg)) {
        return 'Segredos não são aceitos aqui; configure-os no ambiente do servidor.';
    }
    if (/Chave desconhecida/i.test(msg)) return 'Campo não reconhecido.';
    switch (meta?.tipo) {
        case 'int': {
            const faixa = /\((\d+)\.\.(\d+)\)/.exec(msg);
            if (faixa) return `Informe um número entre ${faixa[1]} e ${faixa[2]}.`;
            return 'Informe um número inteiro.';
        }
        case 'bool':
            return 'Informe Sim ou Não.';
        case 'enum':
            return 'Escolha uma das opções disponíveis.';
        case 'lista':
            return /excede/i.test(msg) ? 'Selecione menos opções.' : 'Escolha apenas as opções disponíveis.';
        case 'url': {
            if (/usuário|senha|token|chave|assinatura|segredo|query/i.test(msg)) return 'A URL não pode conter usuário, senha nem token.';
            if (/excede/i.test(msg)) return 'A URL é muito longa.';
            return 'Informe uma URL http/https válida.';
        }
        case 'hora':
            return 'Informe o horário no formato HH:MM.';
        case 'fuso':
            return 'Informe um fuso horário IANA válido (ex.: America/Sao_Paulo).';
        default:
            return 'Valor inválido para este campo.';
    }
}

export function traduzirErrosCampos(categoria, erros) {
    const fonte = erros && typeof erros === 'object' ? erros : {};
    const saida = {};
    for (const [campo, msg] of Object.entries(fonte)) {
        saida[campo] = mensagemErroCampo(categoria, campo, msg);
    }
    return saida;
}

export async function requisitar(caminho, { method = 'GET', body = null, ctx = null, idempotencyKey = null } = {}) {
    const url = caminhoSeguro(caminho);
    if (!url) throw new ErroP4209(400, 'invalid_path', 'Caminho inválido.');
    const headers = { Accept: 'application/json' };
    const opcoes = { method, credentials: 'same-origin', cache: 'no-store', headers };
    if (body !== null && method !== 'GET') {
        headers['Content-Type'] = 'application/json';
        opcoes.body = JSON.stringify(body);
        const token = ctx?.csrf_token ?? ctx?.csrfToken ?? (typeof window !== 'undefined' ? window.__NEXUS_CONTEXT__?.csrf_token : null);
        if (token) headers['X-CSRF-Token'] = token;
        headers['Idempotency-Key'] = idempotencyKey || gerarIdempotencyKey();
    }
    let resposta;
    try {
        resposta = await fetch(url, opcoes);
    } catch {
        throw new ErroP4209(0, 'unavailable', 'Não foi possível falar com o servidor agora. Tente novamente em instantes.');
    }
    let corpo = null;
    try {
        corpo = await resposta.json();
    } catch {
        corpo = null;
    }
    if (!resposta.ok) {
        const e = extrairErro(corpo, resposta.status);
        throw new ErroP4209(resposta.status, e.code, mensagemErro(resposta.status, e.code, e.message, e.erros), e.erros);
    }
    return corpo && typeof corpo === 'object' ? corpo : { data: corpo };
}

function gerarIdempotencyKey() {
    try {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    } catch {
        // fallback abaixo
    }
    return `p4209-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export async function carregarContextoConsole() {
    try {
        const resposta = await fetch(CONSOLE_CONTEXT_URL, {
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { Accept: 'application/json' },
        });
        if (!resposta.ok) return null;
        const corpo = await resposta.json();
        return corpo && typeof corpo === 'object' && 'data' in corpo ? corpo.data : corpo;
    } catch {
        return null;
    }
}

export function normalizarCategoria(bruto) {
    const d = bruto && typeof bruto === 'object' ? bruto : {};
    return {
        categoria: String(d.categoria ?? ''),
        rotulo: String(d.rotulo ?? ''),
        valores: d.valores && typeof d.valores === 'object' ? { ...d.valores } : {},
        sobrescritos: Array.isArray(d.sobrescritos) ? d.sobrescritos : [],
        provedores: Array.isArray(d.provedores) ? d.provedores : null,
    };
}

export function normalizarSettings(bruto) {
    const d = bruto && typeof bruto === 'object' ? bruto : {};
    const categorias = {};
    const fonte = d.categorias && typeof d.categorias === 'object' ? d.categorias : {};
    for (const chave of Object.keys(fonte)) {
        categorias[chave] = normalizarCategoria({ ...fonte[chave], categoria: chave });
    }
    return { versao: String(d.versao ?? ''), categorias };
}

export function normalizarFlags(bruto) {
    const lista = Array.isArray(bruto) ? bruto : Array.isArray(bruto?.data) ? bruto.data : [];
    return lista.map((item) => ({
        flag: String(item?.flag ?? ''),
        rotulo: String(item?.rotulo ?? rotuloFlag(item?.flag)),
        habilitada: Boolean(item?.habilitada),
        padrao: Boolean(item?.padrao),
        atualizada_em: item?.atualizada_em ?? null,
    }));
}

export function normalizarAuditoria(bruto, meta = null) {
    const lista = Array.isArray(bruto) ? bruto : Array.isArray(bruto?.itens) ? bruto.itens : [];
    const itens = lista.map((item) => ({
        id: String(item?.id ?? ''),
        acao: String(item?.acao ?? ''),
        recurso: String(item?.recurso ?? ''),
        ator_tipo: String(item?.ator_tipo ?? ''),
        ator_uuid: item?.ator_uuid ?? null,
        antes: item?.antes && typeof item.antes === 'object' ? item.antes : null,
        depois: item?.depois && typeof item.depois === 'object' ? item.depois : null,
        criado_em: item?.criado_em ?? null,
    }));
    return { itens, total: Number(meta?.total ?? bruto?.total ?? itens.length) || 0 };
}

/* -- API ------------------------------------------------------------------ */

export async function carregarSettings(ctx = null) {
    const corpo = await requisitar(`${P4209_BFF_BASE}/settings`, { ctx });
    return { ...normalizarSettings(corpo?.data ?? corpo), meta: corpo?.meta ?? null };
}

export async function salvarCategoria(categoria, valores, ctx = null) {
    const corpo = await requisitar(`${P4209_BFF_BASE}/settings/${encodeURIComponent(categoria)}`, { method: 'PUT', body: valores, ctx });
    return {
        categoria: normalizarCategoria(corpo?.data ?? corpo),
        meta: { alteracoes: corpo?.meta?.alteracoes ?? {}, alterado: Boolean(corpo?.meta?.alterado) },
    };
}

export async function carregarFlags(ctx = null) {
    const corpo = await requisitar(`${P4209_BFF_BASE}/flags`, { ctx });
    return { itens: normalizarFlags(corpo?.data ?? corpo), meta: corpo?.meta ?? null };
}

export async function salvarFlag(flag, habilitada, ctx = null) {
    const corpo = await requisitar(`${P4209_BFF_BASE}/flags/${encodeURIComponent(flag)}`, { method: 'PUT', body: { habilitada }, ctx });
    const item = corpo?.data ?? corpo ?? {};
    return {
        flag: String(item.flag ?? flag),
        rotulo: String(item.rotulo ?? rotuloFlag(flag)),
        habilitada: Boolean(item.habilitada),
        padrao: Boolean(item.padrao),
        atualizada_em: item.atualizada_em ?? null,
        alterada: Boolean(item.alterada),
    };
}

export async function carregarAuditoria(limite = LIMITE_AUDITORIA_PADRAO, ctx = null) {
    const bruto = Number(limite);
    const n = Number.isFinite(bruto) ? Math.max(LIMITE_AUDITORIA_MIN, Math.min(LIMITE_AUDITORIA_MAX, Math.trunc(bruto))) : LIMITE_AUDITORIA_PADRAO;
    const corpo = await requisitar(`${P4209_BFF_BASE}/settings/auditoria?limite=${encodeURIComponent(String(n))}`, { ctx });
    return normalizarAuditoria(corpo?.data ?? corpo, corpo?.meta ?? null);
}

export function montarQueryPeriodo(de, ate) {
    const params = new URLSearchParams();
    if (de) params.set('de', de);
    if (ate) params.set('ate', ate);
    const qs = params.toString();
    return qs ? `?${qs}` : '';
}

export function validarPeriodoFormulario(de, ate) {
    const a = String(de ?? '').trim();
    const b = String(ate ?? '').trim();
    if (!a && !b) return null;
    if (!a || !b) return 'Informe as duas datas ou deixe em branco para usar os últimos 7 dias.';
    return null;
}

async function blocoRelatorio(nome, de, ate, ctx) {
    try {
        const corpo = await requisitar(`${P4209_BFF_BASE}/relatorios/${nome}${montarQueryPeriodo(de, ate)}`, { ctx });
        return { estado: 'ok', dados: corpo?.data ?? corpo ?? null, erro: null };
    } catch (erro) {
        const e = erroNormalizado(erro);
        const message = mensagemErroRelatorio(e.status, e.code, e.message, e.erros);
        return {
            estado: e.status === 404 && e.code === 'modulo_desativado' ? 'desativado' : 'erro',
            dados: null,
            erro: { ...e, message },
        };
    }
}

export async function carregarRelatorios({ de = '', ate = '', ctx = null, incluirWidgets = true } = {}) {
    const pedidos = [blocoRelatorio('resumo', de, ate, ctx), blocoRelatorio('tentativas-entrega', de, ate, ctx)];
    if (incluirWidgets) pedidos.push(blocoRelatorio('widgets-home', de, ate, ctx));
    const [resumo, tentativas, widgets = null] = await Promise.all(pedidos);
    return { resumo, tentativas, widgets };
}

export async function recarregarBlocoRelatorio(nome, { de = '', ate = '', ctx = null } = {}) {
    return blocoRelatorio(nome, de, ate, ctx);
}

/* -- apresentação de auditoria ------------------------------------------- */

export function rotuloAcaoAuditoria(acao) {
    const mapa = {
        'configuracao.atualizada': 'Configuração atualizada',
        'flag.atualizada': 'Módulo atualizado',
    };
    return mapa[acao] ?? 'Alteração registrada';
}

export function rotuloAtorAuditoria(tipo) {
    if (tipo === 'usuario') return 'Usuário';
    if (tipo === 'api_key') return 'Chave de API da organização';
    return 'Sistema';
}

export function rotuloRecursoAuditoria(recurso) {
    if (META_POR_CATEGORIA[recurso]) return META_POR_CATEGORIA[recurso].rotulo;
    if (String(recurso).startsWith('p4_2_')) return rotuloFlag(recurso);
    return 'Outro';
}

export function formatarValorConfiguracao(categoria, chave, valor) {
    if (valor === null || typeof valor === 'undefined' || valor === '') return 'vazio';
    if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não';
    if (Array.isArray(valor)) {
        if (valor.length === 0) return 'Nenhum';
        return valor.map((v) => rotuloOpcao(categoria, chave, v)).join(', ');
    }
    if (typeof valor === 'object') return 'Outro';
    const meta = metaCampo(categoria, chave);
    if (meta?.tipo === 'enum') return rotuloOpcao(categoria, chave, valor);
    if (meta?.tipo === 'bool') return valor ? 'Sim' : 'Não';
    return String(valor);
}

export function formatarValorAuditoria(chave, valor, categoria = '') {
    return formatarValorConfiguracao(categoria, chave, valor);
}

export function opcoesPorCampo(categoria, campo) {
    return opcoesCampo(categoria, campo);
}

function fusoVisivelP4209(iso) {
    const m = /([+-])(\d{2}):?(\d{2})$/.exec(String(iso ?? ''));
    if (!m) return 'horário de Brasília';
    if (m[1] === '-' && m[2] === '03' && m[3] === '00') return 'horário de Brasília';
    return `UTC${m[1] === '-' ? '−' : '+'}${m[2]}:${m[3]}`;
}

function partesDataHora(data, timeZone) {
    const partes = new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone,
    }).formatToParts(data);
    const get = (tipo) => partes.find((p) => p.type === tipo)?.value ?? '';
    return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}`;
}

export function formatarDataHoraP4209(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    try {
        const m = /([+-])(\d{2}):?(\d{2})$/.exec(String(iso));
        if (m) {
            const minutos = (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
            const ajustada = new Date(d.getTime() + minutos * 60000);
            return `${partesDataHora(ajustada, 'UTC')} (${fusoVisivelP4209(iso)})`;
        }
        if (/Z$/i.test(String(iso))) return `${partesDataHora(d, 'UTC')} (UTC)`;
        return `${partesDataHora(d, 'America/Sao_Paulo')} (horário de Brasília)`;
    } catch {
        return '—';
    }
}

export function formatarNumeroP4209(valor) {
    if (typeof valor !== 'number' || !Number.isFinite(valor)) return '—';
    return new Intl.NumberFormat('pt-BR').format(valor);
}

export function valoresDiferentes(original, rascunho) {
    if (!original || !rascunho) return {};
    const diff = {};
    for (const chave of Object.keys(rascunho)) {
        const a = original[chave];
        const b = rascunho[chave];
        if (Array.isArray(a) && Array.isArray(b)) {
            if (a.length !== b.length || a.some((v, i) => v !== b[i])) diff[chave] = b;
        } else if (a !== b) {
            diff[chave] = b;
        }
    }
    return diff;
}

export function normalizarValorParaEnvio(meta, valor) {
    if (!meta) return valor;
    if (meta.tipo === 'bool') return Boolean(valor);
    if (meta.tipo === 'lista') return Array.isArray(valor) ? valor : [];
    if (meta.tipo === 'int') {
        const texto = String(valor ?? '').trim();
        if (/^-?\d+$/.test(texto)) return Number(texto);
        return texto;
    }
    return typeof valor === 'string' ? valor : String(valor ?? '');
}

/* -- dicionário PT-BR dos relatórios (nota Design 2026-12-31) ------------ */

const DICIONARIOS_RELATORIO = {
    pedido: {
        created: 'Criado',
        ready: 'Pronto',
        dispatched: 'Despachado',
        started: 'Iniciado',
        completed: 'Concluído',
        canceled: 'Cancelado',
        cancelled: 'Cancelado',
        failed: 'Falhou',
        attempt_failed: 'Tentativa de entrega falhou',
        returning: 'Retornando ao depósito',
        returned: 'Devolvido ao depósito',
        sem_status: 'Sem status',
    },
    tentativa: {
        awaiting_dispatch: 'Aguardando despacho',
        waiting: 'Aguardando despacho',
        applied: 'Aplicada',
        returned: 'De volta ao depósito',
        sem_status: 'Sem status',
    },
    motivo: {
        not_home: 'Destinatário ausente',
        refused: 'Recusado',
        damaged: 'Danificado',
        wrong_address: 'Endereço errado',
        no_access: 'Sem acesso',
        unsafe: 'Local inseguro',
        other: 'Outro',
        sem_motivo: 'Sem motivo informado',
    },
    resultado: {
        try_later: 'Tente novamente mais tarde',
        neighbour: 'Vizinho',
        safe_place: 'Lugar seguro',
        depot: 'De volta ao depósito',
        reschedule: 'Reprogramar',
        none: 'Esperando',
        rescheduled: 'Reprogramado',
        sem_resultado: 'Sem resultado informado',
    },
};

export function rotuloStatusRelatorio(chave, tipo = 'pedido') {
    const mapa = DICIONARIOS_RELATORIO[tipo] ?? DICIONARIOS_RELATORIO.pedido;
    return mapa[chave] ?? 'Outro';
}

export function entradasMapa(mapa, tipo = 'pedido') {
    if (!mapa || typeof mapa !== 'object') return [];
    return Object.entries(mapa).map(([chave, total]) => ({
        chave,
        rotulo: rotuloStatusRelatorio(chave, tipo),
        total: Number(total) || 0,
    }));
}

export function formatarDataCurta(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ''));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : '—';
}
