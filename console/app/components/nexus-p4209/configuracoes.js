/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 UI — Configurações/Análises). */
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { action } from '@ember/object';
import { next } from '@ember/runloop';
import { inject as service } from '@ember/service';
import {
    CATEGORIAS_P4209,
    ErroP4209,
    LIMITE_AUDITORIA_MAX,
    LIMITE_AUDITORIA_MIN,
    carregarAuditoria,
    carregarContextoConsole,
    carregarFlags,
    carregarSettings,
    descricaoFlag,
    erroNormalizado,
    formatarDataHoraP4209,
    formatarValorAuditoria,
    formatarValorConfiguracao,
    mensagemErro,
    mensagemErroConfig,
    mensagemErroFlag,
    metaCampo,
    metaCategoria,
    normalizarValorParaEnvio,
    opcoesCampo,
    rotuloAcaoAuditoria,
    rotuloAtorAuditoria,
    rotuloCampo,
    rotuloCategoria,
    rotuloFlag,
    rotuloRecursoAuditoria,
    salvarCategoria,
    salvarFlag,
    traduzirErrosCampos,
    valoresDiferentes,
} from '../../utils/nexus-p42-09';

const PAPEIS = {
    viewer: 'Leitor',
    agent: 'Agente',
    manager: 'Gestor',
};

const PROVEDOR_CAMPO = {
    google_maps: 'google_maps_ativo',
    fcm: 'fcm_ativo',
    apns: 'apns_ativo',
    whatsapp: 'whatsapp_ativo',
    smtp: 'smtp_ativo',
};

function clonar(valores) {
    return JSON.parse(JSON.stringify(valores ?? {}));
}

function focarElemento(el) {
    if (el && typeof el.focus === 'function') {
        if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'center', inline: 'nearest' });
        el.focus();
    }
}

function focarPrimeiroNoModal(seletorPreferido) {
    next(() => {
        if (typeof document === 'undefined') return;
        const modal = document.querySelector('.nexus-p42-modal');
        if (!modal) return;
        const preferido = seletorPreferido ? modal.querySelector(seletorPreferido) : null;
        if (preferido && !preferido.disabled) {
            focarElemento(preferido);
            return;
        }
        const focaveis = modal.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]');
        if (focaveis.length) focarElemento(focaveis[0]);
    });
}

function prenderFocoNoModal(event) {
    if (event.key !== 'Tab') return;
    const modal = typeof document !== 'undefined' ? document.querySelector('.nexus-p42-modal') : null;
    if (!modal) return;
    const focaveis = Array.from(modal.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]'));
    if (!focaveis.length) return;
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];
    if (event.shiftKey && document.activeElement === primeiro) {
        event.preventDefault();
        focarElemento(ultimo);
    } else if (!event.shiftKey && document.activeElement === ultimo) {
        event.preventDefault();
        focarElemento(primeiro);
    }
}

export default class NexusP4209ConfiguracoesComponent extends Component {
    @service('nexus-p4209-flags') nexusFlags;

    @tracked carregando = true;
    @tracked erroGlobal = null;
    @tracked papel = 'viewer';
    @tracked ctx = null;
    @tracked versao = '';
    @tracked categorias = {};
    @tracked categoriaAtiva = 'mapa';
    @tracked rascunhos = {};
    @tracked salvando = false;
    @tracked errosCampo = {};
    @tracked erroSalvar = null;
    @tracked sucesso = null;
    @tracked sucessoDetalhes = [];
    @tracked aba = 'configuracoes';

    @tracked categoriaPendente = null;
    @tracked dialogoDescartarAberto = false;
    _gatilhoCategoria = null;

    @tracked flags = [];
    @tracked flagsCarregando = false;
    @tracked flagsCarregadas = false;
    @tracked flagsErro = null;
    @tracked flagBusy = null;
    @tracked flagPendente = null;
    @tracked flagErro = null;
    @tracked flagSucesso = null;
    @tracked dialogoFlagAberto = false;
    _gatilhoFlag = null;
    _gatilhoFlagChave = null;

    @tracked auditoria = { itens: [], total: 0 };
    @tracked auditoriaCarregando = false;
    @tracked auditoriaCarregada = false;
    @tracked auditoriaErro = null;
    @tracked auditoriaLimite = '50';
    @tracked erroLimite = null;
    @tracked dialogHost = null;
    _dialogHost = null;

    constructor() {
        super(...arguments);
        this.carregar();
    }

    get podeGerir() {
        return this.papel === 'manager';
    }

    get papelLabel() {
        return PAPEIS[this.papel] ?? 'Leitor';
    }

    get motivoSomenteLeitura() {
        if (this.podeGerir) return null;
        return 'Você tem acesso de leitura. Só um gestor pode alterar as configurações.';
    }

    get categoriasAtivas() {
        return CATEGORIAS_P4209.filter((meta) => this.categorias?.[meta.chave]).map((meta) => {
            const dados = this.categorias[meta.chave];
            const rascunho = this.rascunhos?.[meta.chave] ?? dados?.valores ?? {};
            const sujo = Object.keys(valoresDiferentes(dados?.valores, rascunho)).length > 0;
            return {
                chave: meta.chave,
                rotulo: meta.rotulo,
                ativa: meta.chave === this.categoriaAtiva,
                sujo,
                sobrescritos: (dados?.sobrescritos ?? []).length,
            };
        });
    }

    get categoriaMeta() {
        return metaCategoria(this.categoriaAtiva);
    }

    get categoriaDados() {
        return this.categorias?.[this.categoriaAtiva] ?? null;
    }

    get categoriaRotulo() {
        return this.categoriaMeta?.rotulo ?? rotuloCategoria(this.categoriaAtiva);
    }

    get categoriaDescricao() {
        return this.categoriaMeta?.descricao ?? '';
    }

    get rascunhoAtivo() {
        return this.rascunhos?.[this.categoriaAtiva] ?? this.categoriaDados?.valores ?? {};
    }

    get sobrescritosAtivos() {
        const lista = this.categoriaDados?.sobrescritos ?? [];
        return lista.map((chave) => rotuloCampo(this.categoriaAtiva, chave));
    }

    get camposAtivos() {
        const meta = this.categoriaMeta;
        if (!meta) return [];
        const valores = this.rascunhoAtivo ?? {};
        const erros = this.errosCampo ?? {};
        const sobrescritos = this.categoriaDados?.sobrescritos ?? [];
        return meta.campos.map((campo) => {
            const valor = valores[campo.chave];
            const opcoes = Object.entries(opcoesCampo(meta.chave, campo.chave)).map(([chave, rotulo]) => ({ valor: chave, rotulo }));
            const selecionados = Array.isArray(valor) ? valor : [];
            const sobrescrito = sobrescritos.includes(campo.chave);
            return {
                ...campo,
                id: `nexus-p42-campo-${meta.chave}-${campo.chave}`,
                valor: typeof valor === 'undefined' || valor === null ? '' : valor,
                opcoes,
                opcoesLista: opcoes.map((o) => ({ ...o, marcado: selecionados.includes(o.valor) })),
                erro: erros[campo.chave] ?? null,
                invalido: Boolean(erros[campo.chave]),
                sobrescrito,
                badge: sobrescrito ? 'Personalizado' : 'Padrão',
                desabilitado: !this.podeGerir || this.salvando,
            };
        });
    }

    get alteracoesCalculadas() {
        const dados = this.categoriaDados;
        if (!dados) return {};
        return valoresDiferentes(dados.valores, this.rascunhoAtivo);
    }

    get semAlteracoes() {
        return Object.keys(this.alteracoesCalculadas).length === 0;
    }

    get provedoresStatus() {
        const lista = this.categoriaDados?.provedores;
        if (!Array.isArray(lista)) return [];
        return lista.map((item) => {
            const chave = String(item?.chave ?? '');
            const campo = String(item?.campo ?? PROVEDOR_CAMPO[chave] ?? '');
            const meta = metaCampo('provedores', campo);
            const rotulo = meta?.rotulo ?? rotuloCampo('provedores', campo);
            const ativo = Boolean(item?.ativo);
            const segredoConfigurado = Boolean(item?.segredo_configurado);
            return {
                chave,
                rotulo,
                ativo,
                segredo_configurado: segredoConfigurado,
                aviso: ativo && !segredoConfigurado,
            };
        });
    }

    get provedoresCampo() {
        return this.camposAtivos.filter((campo) => (this.categoriaDados?.provedores ?? []).some((p) => (p.campo ?? PROVEDOR_CAMPO[p.chave]) === campo.chave));
    }

    get flagsLista() {
        return (this.flags ?? []).map((item) => ({
            ...item,
            rotuloExibido: rotuloFlag(item.flag),
            ajuda: descricaoFlag(item.flag),
            atualizadaFormatada: item.atualizada_em ? formatarDataHoraP4209(item.atualizada_em) : null,
            desabilitada: !this.podeGerir || Boolean(this.flagBusy),
        }));
    }

    get flagPendenteRotulo() {
        return rotuloFlag(this.flagPendente?.flag);
    }

    get acaoDialogoFlag() {
        if (!this.flagPendente) return '';
        return this.flagPendente.habilitada ? 'Desativar' : 'Ativar';
    }

    get tituloDialogoFlag() {
        return `${this.acaoDialogoFlag} ${this.flagPendenteRotulo}?`;
    }

    get corpoDialogoFlag() {
        if (!this.flagPendente) return '';
        const ativar = this.acaoDialogoFlag === 'Ativar';
        if (this.flagPendente.flag === 'p4_2_09_relatorios_settings') {
            return ativar
                ? 'As telas de Análises e Relatórios sob demanda desta organização passam a ficar disponíveis. As demais configurações não são alteradas. A ativação fica registrada na auditoria.'
                : 'As telas de Análises e Relatórios sob demanda deixam de ficar disponíveis para a organização. As demais configurações não são alteradas. A desativação fica registrada na auditoria.';
        }
        return ativar
            ? 'O módulo passa a ficar disponível para esta organização. A ativação fica registrada na auditoria.'
            : 'As telas do módulo deixam de ficar disponíveis para a organização. A desativação fica registrada na auditoria.';
    }

    get textoBotaoFlag() {
        const ativar = this.acaoDialogoFlag === 'Ativar';
        if (this.flagBusy) return ativar ? 'Ativando…' : 'Desativando…';
        return ativar ? 'Ativar módulo' : 'Desativar módulo';
    }

    get auditoriaItens() {
        return (this.auditoria?.itens ?? []).map((item) => {
            const ehConfig = item.acao === 'configuracao.atualizada';
            const chaves = Array.from(new Set([...Object.keys(item.antes ?? {}), ...Object.keys(item.depois ?? {})]));
            const mudancas = chaves.map((chave) => ({
                chave,
                rotulo: ehConfig ? rotuloCampo(item.recurso, chave) : chave === 'habilitada' ? 'Ativada' : 'Valor',
                antes: ehConfig
                    ? formatarValorConfiguracao(item.recurso, chave, item.antes ? item.antes[chave] : null)
                    : formatarValorAuditoria(chave, item.antes ? item.antes[chave] : null, item.recurso),
                depois: ehConfig
                    ? formatarValorConfiguracao(item.recurso, chave, item.depois ? item.depois[chave] : null)
                    : formatarValorAuditoria(chave, item.depois ? item.depois[chave] : null, item.recurso),
            }));
            return {
                id: item.id,
                acao: rotuloAcaoAuditoria(item.acao),
                recurso: rotuloRecursoAuditoria(item.recurso),
                ator: rotuloAtorAuditoria(item.ator_tipo),
                quando: formatarDataHoraP4209(item.criado_em),
                mudancas,
            };
        });
    }

    get auditoriaVazia() {
        return this.auditoriaCarregada && !this.auditoriaCarregando && !this.auditoriaErro && this.auditoriaItens.length === 0;
    }

    get auditoriaResumo() {
        const total = Number(this.auditoria?.total) || 0;
        const mostrados = this.auditoriaItens.length;
        if (!total) return '';
        if (mostrados < total) return `${mostrados} de ${total} alterações`;
        return total === 1 ? '1 alteração' : `${total} alterações`;
    }

    @action
    async carregar() {
        this.carregando = true;
        this.erroGlobal = null;
        this.errosCampo = {};
        this.erroSalvar = null;
        this.sucesso = null;
        this.sucessoDetalhes = [];
        try {
            const contexto = await carregarContextoConsole();
            this.ctx = contexto;
            this.papel = contexto?.papel ?? 'viewer';
            const settings = await carregarSettings(contexto);
            this.versao = settings.versao;
            this.categorias = settings.categorias;
            const rascunhos = {};
            for (const [chave, dados] of Object.entries(settings.categorias)) {
                rascunhos[chave] = clonar(dados.valores);
            }
            this.rascunhos = rascunhos;
            if (!this.categorias[this.categoriaAtiva]) {
                this.categoriaAtiva = this.categoriasAtivas[0]?.chave ?? 'mapa';
            }
        } catch (erro) {
            const e = erroNormalizado(erro);
            this.erroGlobal = {
                status: e.status,
                code: e.code,
                message: mensagemErroConfig(e.status, e.code, e.message, e.erros),
            };
        } finally {
            this.carregando = false;
        }
    }

    @action
    recarregar() {
        this.carregar();
    }

    @action
    silenciarRascunhoGlobal(event) {
        // O settings-bar global escuta input/change no canvas; nossos campos têm
        // rascunho próprio (botão Salvar/Descartar) e não podem virar "unsaved".
        event.stopPropagation();
    }

    @action
    prepararDialogHost() {
        if (typeof document === 'undefined') return;
        if (!this._dialogHost || !this._dialogHost.isConnected) {
            const host = document.createElement('div');
            host.className = 'nexus-p42-dialog-host';
            host.setAttribute('data-test-p42-dialog-host', '');
            document.body.appendChild(host);
            this._dialogHost = host;
        }
        this.dialogHost = this._dialogHost;
    }

    @action
    limparDialogHost() {
        if (this._dialogHost?.parentNode) this._dialogHost.parentNode.removeChild(this._dialogHost);
        this._dialogHost = null;
        this.dialogHost = null;
    }

    aplicarCategoria(chave) {
        this.categoriaAtiva = chave;
        this.errosCampo = {};
        this.erroSalvar = null;
        this.sucesso = null;
        this.sucessoDetalhes = [];
    }

    @action
    selecionarCategoria(chave, event) {
        if (this.salvando || chave === this.categoriaAtiva) return;
        if (Object.keys(this.alteracoesCalculadas).length > 0) {
            this._gatilhoCategoria = event?.currentTarget ?? event?.target ?? null;
            this.categoriaPendente = chave;
            this.dialogoDescartarAberto = true;
            focarPrimeiroNoModal('[data-test-p42-descartar-cancelar]');
            return;
        }
        this.aplicarCategoria(chave);
    }

    @action
    selecionarCategoriaSelect(event) {
        const chave = event?.target?.value;
        if (!chave || this.salvando || chave === this.categoriaAtiva) return;
        if (Object.keys(this.alteracoesCalculadas).length > 0) {
            this._gatilhoCategoria = event?.target ?? null;
            this.categoriaPendente = chave;
            this.dialogoDescartarAberto = true;
            focarPrimeiroNoModal('[data-test-p42-descartar-cancelar]');
            return;
        }
        this.aplicarCategoria(chave);
        next(() => {
            const select = typeof document !== 'undefined' ? document.querySelector('[data-test-p42-categoria-select]') : null;
            if (select) select.value = chave;
        });
    }

    @action
    focarModalDescartar() {
        focarPrimeiroNoModal('[data-test-p42-descartar-cancelar]');
    }

    @action
    tratarTecladoDescartar(event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            this.cancelarDescartar();
            return;
        }
        prenderFocoNoModal(event);
    }

    @action
    cancelarDescartar() {
        this.dialogoDescartarAberto = false;
        this.categoriaPendente = null;
        const gatilho = this._gatilhoCategoria;
        this._gatilhoCategoria = null;
        if (gatilho && gatilho.tagName === 'SELECT') gatilho.value = this.categoriaAtiva;
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            if (gatilho && gatilho.isConnected) {
                focarElemento(gatilho);
                return;
            }
            const ativo = document.querySelector('.nexus-p42-cat.is-active');
            if (ativo) focarElemento(ativo);
        });
    }

    @action
    confirmarDescartar() {
        const chave = this.categoriaPendente;
        this.dialogoDescartarAberto = false;
        this.categoriaPendente = null;
        const gatilho = this._gatilhoCategoria;
        this._gatilhoCategoria = null;
        if (chave) this.aplicarCategoria(chave);
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            if (gatilho && gatilho.tagName === 'SELECT' && gatilho.isConnected) {
                gatilho.value = chave ?? this.categoriaAtiva;
                focarElemento(gatilho);
                return;
            }
            const ativo = document.querySelector('.nexus-p42-cat.is-active');
            if (ativo) focarElemento(ativo);
        });
    }

    @action
    selecionarAba(aba) {
        if (!['configuracoes', 'flags', 'auditoria'].includes(aba)) return;
        this.aba = aba;
        if (aba === 'flags' && !this.flagsCarregadas && !this.flagsCarregando) this.carregarFlags();
        if (aba === 'auditoria' && !this.auditoriaCarregada && !this.auditoriaCarregando) this.carregarAuditoriaAtual();
    }

    @action
    tratarTecladoAbas(event) {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' && event.key !== 'Home' && event.key !== 'End') return;
        event.preventDefault();
        const abas = ['configuracoes', 'flags', 'auditoria'];
        let i = abas.indexOf(this.aba);
        if (event.key === 'ArrowRight') i = (i + 1) % abas.length;
        else if (event.key === 'ArrowLeft') i = (i - 1 + abas.length) % abas.length;
        else if (event.key === 'Home') i = 0;
        else i = abas.length - 1;
        const alvo = abas[i];
        this.selecionarAba(alvo);
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            const el = typeof document !== 'undefined' ? document.getElementById(`nexus-p42-aba-${alvo}`) : null;
            focarElemento(el);
        });
    }

    focarPrimeiroInvalido() {
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            const el = typeof document !== 'undefined' ? document.querySelector('.nexus-p42-painel [aria-invalid="true"]') : null;
            focarElemento(el);
        });
    }

    @action
    atualizarCampo(chave, event) {
        if (!this.podeGerir || this.salvando) return;
        const alvo = event?.target;
        const valor = alvo && alvo.type === 'checkbox' ? Boolean(alvo.checked) : (alvo?.value ?? '');
        this.definirValor(chave, valor);
    }

    @action
    alternarLista(chave, valorOpcao, event) {
        if (!this.podeGerir || this.salvando) return;
        const atual = Array.isArray(this.rascunhoAtivo?.[chave]) ? this.rascunhoAtivo[chave] : [];
        const marcado = Boolean(event?.target?.checked);
        const proximo = marcado ? Array.from(new Set([...atual, valorOpcao])) : atual.filter((v) => v !== valorOpcao);
        this.definirValor(chave, proximo);
    }

    definirValor(chave, valor) {
        const atual = this.rascunhos?.[this.categoriaAtiva] ?? {};
        this.rascunhos = {
            ...this.rascunhos,
            [this.categoriaAtiva]: { ...atual, [chave]: valor },
        };
        if (this.errosCampo?.[chave]) {
            const proximo = { ...this.errosCampo };
            delete proximo[chave];
            this.errosCampo = proximo;
        }
        this.erroSalvar = null;
        this.sucesso = null;
        this.sucessoDetalhes = [];
    }

    @action
    descartarAlteracoes() {
        if (this.salvando) return;
        const dados = this.categoriaDados;
        if (!dados) return;
        this.rascunhos = { ...this.rascunhos, [this.categoriaAtiva]: clonar(dados.valores) };
        this.errosCampo = {};
        this.erroSalvar = null;
        this.sucesso = null;
        this.sucessoDetalhes = [];
    }

    descreverAlteracoes(alteracoes) {
        const lista = [];
        for (const [chave, mudanca] of Object.entries(alteracoes ?? {})) {
            const antes = mudanca && typeof mudanca === 'object' ? mudanca.antes : null;
            const depois = mudanca && typeof mudanca === 'object' ? mudanca.depois : null;
            lista.push({
                chave,
                rotulo: rotuloCampo(this.categoriaAtiva, chave),
                antes: formatarValorConfiguracao(this.categoriaAtiva, chave, antes),
                depois: formatarValorConfiguracao(this.categoriaAtiva, chave, depois),
            });
        }
        return lista;
    }

    @action
    async salvar(event) {
        event?.preventDefault?.();
        if (!this.podeGerir) {
            this.erroSalvar = { status: 403, message: this.motivoSomenteLeitura, conflito: false };
            return;
        }
        if (this.salvando) return;
        const diff = this.alteracoesCalculadas;
        if (Object.keys(diff).length === 0) return;
        const corpo = {};
        for (const chave of Object.keys(diff)) {
            corpo[chave] = normalizarValorParaEnvio(metaCampo(this.categoriaAtiva, chave), diff[chave]);
        }
        this.salvando = true;
        this.errosCampo = {};
        this.erroSalvar = null;
        this.sucesso = null;
        this.sucessoDetalhes = [];
        try {
            const res = await salvarCategoria(this.categoriaAtiva, corpo, this.ctx);
            const categoria = res.categoria;
            this.categorias = { ...this.categorias, [this.categoriaAtiva]: categoria };
            this.rascunhos = { ...this.rascunhos, [this.categoriaAtiva]: clonar(categoria.valores) };
            if (res.meta?.alterado && res.meta?.alteracoes && Object.keys(res.meta.alteracoes).length > 0) {
                this.sucesso = 'Configurações salvas.';
                this.sucessoDetalhes = this.descreverAlteracoes(res.meta.alteracoes);
            } else {
                this.sucesso = 'Nenhuma alteração para salvar.';
                this.sucessoDetalhes = [];
            }
            this.auditoriaCarregada = false;
        } catch (erro) {
            const e = erroNormalizado(erro);
            this.errosCampo = traduzirErrosCampos(this.categoriaAtiva, e.erros);
            this.erroSalvar = {
                status: e.status,
                code: e.code,
                message: mensagemErroConfig(e.status, e.code, e.message, e.erros),
                conflito: e.status === 409,
            };
            this.focarPrimeiroInvalido();
        } finally {
            this.salvando = false;
        }
    }

    /* -- Módulos (flags P7) ------------------------------------------------ */

    @action
    async carregarFlags() {
        this.flagsCarregando = true;
        this.flagsErro = null;
        try {
            const res = await carregarFlags(this.ctx);
            this.flags = res.itens;
            this.flagsCarregadas = true;
            this.nexusFlags?.sincronizar?.(res.itens);
        } catch (erro) {
            const e = erroNormalizado(erro);
            this.flagsErro = { status: e.status, code: e.code, message: mensagemErroFlag(e.status, e.code, e.message, e.erros) };
        } finally {
            this.flagsCarregando = false;
        }
    }

    @action
    pedirAlternarFlag(item, event) {
        if (!this.podeGerir || this.flagBusy) return;
        this._gatilhoFlag = event?.currentTarget ?? null;
        this._gatilhoFlagChave = item?.flag ?? null;
        this.flagPendente = item;
        this.flagErro = null;
        this.flagSucesso = null;
        this.dialogoFlagAberto = true;
        focarPrimeiroNoModal('[data-test-p42-flag-cancelar]');
    }

    @action
    cancelarFlag() {
        if (this.flagBusy) return;
        this.dialogoFlagAberto = false;
        this.flagErro = null;
        this.flagPendente = null;
        this.devolverFocoFlag();
    }

    devolverFocoFlag() {
        const chave = this._gatilhoFlagChave;
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            let alvo = this._gatilhoFlag;
            if (!alvo || !alvo.isConnected) {
                alvo = chave && typeof document !== 'undefined' ? document.querySelector(`[data-test-p42-flag-toggle="${chave}"]`) : null;
            }
            focarElemento(alvo);
            this._gatilhoFlag = null;
            this._gatilhoFlagChave = null;
        });
    }

    @action
    async confirmarFlag() {
        const alvo = this.flagPendente;
        if (!alvo || this.flagBusy) return;
        if (!this.podeGerir) {
            this.flagErro = { status: 403, message: this.motivoSomenteLeitura, conflito: false };
            return;
        }
        this.flagBusy = alvo.flag;
        this.flagErro = null;
        try {
            const res = await salvarFlag(alvo.flag, !alvo.habilitada, this.ctx);
            this.flags = (this.flags ?? []).map((item) => (item.flag === res.flag ? { ...item, ...res } : item));
            this.nexusFlags?.atualizarFlag?.(res.flag, res.habilitada);
            this.flagSucesso = res.habilitada ? 'Módulo ativado.' : 'Módulo desativado.';
            this.dialogoFlagAberto = false;
            this.flagPendente = null;
            this.auditoriaCarregada = false;
            this.devolverFocoFlag();
        } catch (erro) {
            const e = erroNormalizado(erro);
            this.flagErro = {
                status: e.status,
                code: e.code,
                message: mensagemErroFlag(e.status, e.code, e.message, e.erros),
                conflito: e.status === 409,
            };
        } finally {
            this.flagBusy = null;
        }
    }

    @action
    recarregarFlagsConflito() {
        this.dialogoFlagAberto = false;
        this.flagErro = null;
        this.flagPendente = null;
        this.carregarFlags();
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            const tentar = document.querySelector('[data-test-p42-flag-toggle]');
            if (tentar) focarElemento(tentar);
        });
    }

    @action
    focarModalFlag() {
        focarPrimeiroNoModal('[data-test-p42-flag-cancelar]');
    }

    @action
    tratarTecladoFlag(event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            this.cancelarFlag();
            return;
        }
        prenderFocoNoModal(event);
    }

    /* -- Auditoria --------------------------------------------------------- */

    @action
    atualizarLimite(event) {
        this.auditoriaLimite = event?.target?.value ?? '';
        this.erroLimite = null;
    }

    @action
    async carregarAuditoriaAtual(event) {
        event?.preventDefault?.();
        const bruto = String(this.auditoriaLimite ?? '').trim();
        if (!/^\d+$/.test(bruto) || Number(bruto) < LIMITE_AUDITORIA_MIN || Number(bruto) > LIMITE_AUDITORIA_MAX) {
            this.erroLimite = `Informe um número inteiro entre ${LIMITE_AUDITORIA_MIN} e ${LIMITE_AUDITORIA_MAX}.`;
            return;
        }
        this.auditoriaCarregando = true;
        this.auditoriaErro = null;
        this.erroLimite = null;
        try {
            const res = await carregarAuditoria(Number(bruto), this.ctx);
            this.auditoria = res;
            this.auditoriaCarregada = true;
        } catch (erro) {
            const e = erroNormalizado(erro);
            this.auditoriaErro = { status: e.status, code: e.code, message: mensagemErro(e.status, e.code, e.message, e.erros) };
        } finally {
            this.auditoriaCarregando = false;
        }
    }

    get erroP4209() {
        return ErroP4209;
    }
}
