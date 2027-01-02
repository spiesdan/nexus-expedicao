/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P4.1 UI/F2). */
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { action } from '@ember/object';
import { next } from '@ember/runloop';
import {
    LINHAS_DO_CAIXA,
    ErroP41,
    acaoSeparacao,
    buscarCargaComplementos,
    buscarPedidoComplementos,
    caminhoSeguro,
    carregarContextoConsole,
    centavosParaTexto,
    conciliarCargaApi,
    formatarCentavos,
    formatarDataHora,
    formatarQuantidade,
    labelEstadoAviso,
    labelFonte,
    labelPrecisao,
    normalizarConciliacao,
    normalizarFechamento,
    normalizarPublicacao,
    normalizarSeparacao,
    paraCentavos,
    paraCentavosConfirmacao,
    publicarCarga,
    salvarFechamentoApi,
} from '../../utils/nexus-p41';

const PAPEIS = {
    viewer: 'Leitor',
    agent: 'Agente',
    manager: 'Gestor',
};

function mensagemDeErro(erro) {
    return {
        status: erro?.status ?? 0,
        code: erro?.code ?? 'erro',
        message: erro?.message ?? 'Não foi possível concluir a operação.',
        details: erro?.details ?? null,
    };
}

function textoDetalhes(details) {
    if (!details) return null;
    if (typeof details === 'string') return details;
    if (Array.isArray(details)) {
        return details.map((item) => textoDetalhes(item)).filter(Boolean).join(' ');
    }
    if (typeof details === 'object') {
        const partes = [];
        const tecnicas = new Set(['campo', 'field', 'path', 'regra', 'recurso', 'code', 'status', 'order_id', 'id']);
        for (const [chave, valor] of Object.entries(details)) {
            if (tecnicas.has(chave)) continue;
            const texto = textoDetalhes(valor);
            if (texto) partes.push(texto);
        }
        return partes.join(' ') || null;
    }
    return String(details);
}

function pendenciasDeDetalhes(details) {
    const fonte = details && typeof details === 'object' ? details.pendencias ?? details.details?.pendencias ?? null : null;
    if (!Array.isArray(fonte)) return [];
    return fonte
        .filter((item) => item && typeof item === 'object')
        .map((item) => ({
            regra: item.regra ?? null,
            recurso: item.recurso ?? null,
            motivo: item.motivo ?? 'Pendência para publicar a rota.',
            como_resolver: item.como_resolver ?? null,
        }));
}

export default class NexusP41PanelComponent extends Component {
    @tracked carregando = true;
    @tracked erroGlobal = null;
    @tracked dados = null;
    @tracked errosBloco = {};
    @tracked papel = 'viewer';
    @tracked ctx = null;
    @tracked filtroBusca = '';
    @tracked busyKey = null;
    @tracked erroAcao = null;
    @tracked sucessoAcao = null;
    @tracked relatoGate = null;
    @tracked pendenciasGate422 = [];
    @tracked acaoFalha = null;
    @tracked linhasTexto = {};
    @tracked conferidos = {};
    @tracked conferente = '';
    @tracked observacao = '';
    @tracked formSujo = false;
    @tracked errosCampo = {};
    @tracked erroFechamento = null;
    @tracked pdfBusy = null;
    @tracked erroPdf = null;
    @tracked dialogoConciliarAberto = false;
    @tracked dialogoPublicarAberto = false;
    @tracked publicando = false;
    @tracked conciliacao = null;
    @tracked mapasFalhos = {};
    @tracked gatilhoFoco = null;
    @tracked dialogHost = null;
    _dialogHost = null;
    @tracked confirmacoesForm = {};
    @tracked errosConfirmacao = {};
    @tracked erroConciliacao = null;
    @tracked erroConciliacaoStatus = null;

    constructor() {
        super(...arguments);
        this.carregar();
    }

    get contexto() {
        return this.args.context ?? 'manifest';
    }

    get ehPedido() {
        return this.contexto === 'order';
    }

    get idPedido() {
        return this.args.order?.id ?? null;
    }

    get idCarga() {
        if (this.args.cargaId) return this.args.cargaId;
        const manifest = this.args.manifest;
        if (this.contexto === 'manifest') {
            return manifest?.shipment_id ?? manifest?.carga_id ?? manifest?.nexus_id ?? manifest?.id ?? this.args.manifestId ?? null;
        }
        return (
            manifest?.shipment_id ??
            manifest?.carga_id ??
            manifest?.nexus_id ??
            manifest?.id ??
            this.args.manifestId ??
            this.args.order?.shipment_id ??
            this.args.order?.carga_id ??
            this.args.order?.nexus_id ??
            this.args.order?.shipment?.id ??
            null
        );
    }

    get papelLabel() {
        return PAPEIS[this.papel] ?? 'Leitor';
    }

    get podeOperar() {
        return this.papel === 'agent' || this.papel === 'manager';
    }

    get podeGerir() {
        return this.papel === 'manager';
    }

    get motivoBloqueioPapel() {
        if (this.podeOperar) return null;
        return 'Seu papel atual permite apenas leitura. Peça a um agente ou gestor para operar esta carga.';
    }

    get motivoBloqueioGestor() {
        if (this.podeGerir) return null;
        return 'Gravar e conciliar exigem papel de gestor. Você continua podendo ler os dados da carga.';
    }

    rotuloPapel(valor) {
        return PAPEIS[valor] ?? valor ?? '';
    }

    /* -- erros por bloco ------------------------------------------------------ */

    get erroSelecao() { return this.errosBloco?.selecao ?? null; }
    get erroSeparacao() { return this.errosBloco?.separacao ?? null; }
    get erroPublicacao() { return this.errosBloco?.publicacao ?? null; }
    get erroEnderecos() { return this.errosBloco?.enderecos ?? null; }
    get erroFechamentoBloco() { return this.errosBloco?.fechamento ?? null; }
    get erroTimeline() { return this.errosBloco?.timeline ?? null; }
    get erroPedido() { return this.errosBloco?.pedido ?? null; }
    get erroEnderecoOrder() { return this.errosBloco?.endereco ?? null; }

    /* -- seleção / separação / publicação ------------------------------------- */

    get selecao() {
        return this.dados?.selecao ?? null;
    }

    get limiteSelecaoCheio() {
        const s = this.selecao;
        return Boolean(s && s.limite > 0 && s.selecionados >= s.limite);
    }

    get separacao() {
        return this.dados?.separacao ?? null;
    }

    get separacaoItens() {
        const itens = this.separacao?.itens ?? [];
        const filtro = this.filtroBusca.trim().toLowerCase();
        if (!filtro) return itens;
        return itens.filter((item) => `${item.numero ?? ''} ${item.order_id ?? ''}`.toLowerCase().includes(filtro));
    }

    get textoBuscaVazio() {
        const sep = this.separacao;
        if (!sep) return null;
        if (sep.total === 0) return 'Sem pedidos para separar';
        if (this.filtroBusca.trim() && this.separacaoItens.length === 0) return 'Nenhum pedido encontrado para a busca.';
        return null;
    }

    get tudoSeparado() {
        return Boolean(this.separacao && this.separacao.total > 0 && this.separacao.a_separar === 0);
    }

    get publicacao() {
        return this.dados?.publicacao ?? null;
    }

    get gatePublicacao() {
        return this.publicacao?.gate ?? null;
    }

    get gateBloqueado() {
        if (!this.publicacao || !this.gatePublicacao) return true;
        return !this.gatePublicacao.liberado;
    }

    get pendenciasGate() {
        return this.gatePublicacao?.pendencias ?? [];
    }

    get pendenciasSeparacao() {
        return this.pendenciasGate.filter((p) => p.regra === 'separacao' && p.recurso !== 'carga');
    }

    get outrasPendenciasGate() {
        return this.pendenciasGate.filter((p) => !(p.regra === 'separacao' && p.recurso !== 'carga'));
    }

    get motivoGateBloqueio() {
        const n = this.separacao?.a_separar ?? 0;
        if (n === 1) return 'Faltam separar 1 pedido';
        if (n > 1) return `${n} pedidos faltam separar`;
        if (this.publicacao && this.gatePublicacao && !this.gatePublicacao.liberado) {
            const primeira = this.pendenciasGate[0];
            if (primeira?.motivo) return primeira.motivo;
            return 'Há pendências para publicar a rota.';
        }
        if (!this.publicacao) return 'Gate de publicação indisponível.';
        return null;
    }

    get revisaoManifesto() {
        return this.args.manifest?.revision ?? this.publicacao?.versao ?? null;
    }

    get primeiraPublicacao() {
        return Boolean(this.publicacao?.primeira_publicacao);
    }

    get avisoConfirmacaoPublicacao() {
        if (!this.publicacao) return 'Publicar esta rota?';
        if (this.primeiraPublicacao) return 'Na primeira publicação, os clientes recebem o aviso por WhatsApp.';
        return 'Esta rota já foi publicada. Republicar não envia novo aviso por WhatsApp.';
    }

    get podeTentarNovamente() {
        return Boolean(this.acaoFalha && this.erroAcao && Number(this.erroAcao.status) >= 500);
    }

    /* -- aviso WhatsApp ------------------------------------------------------- */

    get avisoWhatsapp() {
        return this.publicacao?.aviso_whatsapp ?? null;
    }

    get avisoEstadoDetalhe() {
        const a = this.avisoWhatsapp;
        if (!a) return null;
        if (a.estado === 'falhou') return a.motivo ? `Falhou — ${a.motivo}` : 'Falhou';
        return labelEstadoAviso(a.estado);
    }

    get avisoConfirmacaoTexto() {
        if (!this.avisoWhatsapp) return null;
        if (this.primeiraPublicacao) return 'Na primeira publicação, os clientes recebem o aviso por WhatsApp.';
        return 'Esta rota já foi publicada. Republicar não envia novo aviso por WhatsApp.';
    }

    get avisoPillTone() {
        const estado = this.avisoWhatsapp?.estado;
        if (estado === 'enviado') return 'ok';
        if (estado === 'falhou') return 'critical';
        return 'warn';
    }

    /* -- endereço/CNEFE/é aqui ------------------------------------------------ */

    get enderecos() {
        return this.dados?.enderecos?.itens ?? [];
    }

    get enderecoPedido() {
        return this.dados?.endereco ?? null;
    }

    get semCargaEndereco() {
        return Boolean(this.ehPedido && this.dados?.semCarga && !this.enderecoPedido && !this.erroEnderecoOrder);
    }

    fonteLabel(end) {
        return labelFonte(end?.fonte);
    }

    precisaoLabel(end) {
        return labelPrecisao(end?.precisao);
    }

    coordenadas(end) {
        if (!end || typeof end.latitude !== 'number' || typeof end.longitude !== 'number') return null;
        return `${end.latitude.toFixed(5)}, ${end.longitude.toFixed(5)}`;
    }

    mapaUrl(end) {
        return caminhoSeguro(end?.mapa?.mapa_url ?? null);
    }

    mapaAtribuicao(end) {
        return end?.mapa?.atribuicao || '© OpenStreetMap contributors';
    }

    @action
    mostrarMapa(end, chave) {
        if (!caminhoSeguro(end?.mapa?.mapa_url ?? null)) return false;
        return !this.mapasFalhos?.[chave || 'mapa'];
    }

    @action
    mapaFalhou(chave) {
        this.mapasFalhos = { ...(this.mapasFalhos ?? {}), [chave]: true };
    }

    recuperacaoTexto(end) {
        const r = end?.recuperacao;
        if (!r) return null;
        return `Endereço recuperado · ${labelFonte(r.fonte)} · confiança ${r.confianca ?? ''}`.replace(/\s+$/, '');
    }

    /* -- pedido comercial/fiscal ---------------------------------------------- */

    get pedidoComercial() {
        return this.dados?.pedido ?? null;
    }

    get pedidoItens() {
        return Array.isArray(this.pedidoComercial?.itens) ? this.pedidoComercial.itens : [];
    }

    get pedidoTemItens() {
        return this.pedidoItens.length > 0;
    }

    get pedidoTotalTexto() {
        return formatarCentavos(this.pedidoComercial?.total_cents);
    }

    get pedidoDocumentoUrl() {
        return caminhoSeguro(this.pedidoComercial?.documento_fiscal_url ?? null);
    }

    get pedidoLinkUrl() {
        return caminhoSeguro(this.pedidoComercial?.pedido_url ?? null);
    }

    get pedidoReconferir() {
        return Boolean(this.pedidoComercial?.reconferir);
    }

    get pedidoReconferirMotivo() {
        return this.pedidoComercial?.reconferir?.motivo ?? null;
    }

    /* -- fechamento ----------------------------------------------------------- */

    get fechamento() {
        return this.dados?.fechamento ?? null;
    }

    get fechamentoSituacaoTexto() {
        if (!this.fechamento?.conferido_em) return 'Ainda não conferido';
        return `Conferido em ${formatarDataHora(this.fechamento.conferido_em)}`;
    }

    get fechamentoConciliadoTexto() {
        if (!this.fechamento?.conciliado_em) return null;
        return `Conciliado em ${formatarDataHora(this.fechamento.conciliado_em)}`;
    }

    get linhasParaTela() {
        return LINHAS_DO_CAIXA.map((linha) => ({
            chave: linha.chave,
            campo: linha.campo,
            rotulo: linha.rotulo,
            ajuda: linha.ajuda,
            valor: this.linhasTexto[linha.chave] ?? centavosParaTexto(this.fechamento?.linhas?.[linha.campo] ?? 0),
            erro: this.errosCampo[linha.chave] ?? this.errosCampo[linha.campo] ?? null,
        }));
    }

    get fechamentoPedidos() {
        return this.fechamento?.pedidos ?? [];
    }

    get totaisFechamento() {
        return this.fechamento?.totais ?? null;
    }

    get totaisTotalTexto() {
        return formatarCentavos(this.totaisFechamento?.total_liquido_entregue_ao_caixa_cents);
    }

    get totaisDiferencaTexto() {
        const t = this.totaisFechamento;
        if (!t) return '—';
        const valor = formatarCentavos(Math.abs(t.diferenca_cents ?? 0));
        if (t.situacao === 'bateu') return 'O caixa bateu.';
        if (t.situacao === 'sobra') return `Sobra de ${valor}`;
        if (t.situacao === 'falta') return `Falta de ${valor}`;
        return '—';
    }

    get totaisTone() {
        return this.totaisFechamento?.situacao === 'bateu' ? 'ok' : 'warn';
    }

    get romaneioUrl() {
        return caminhoSeguro(this.fechamento?.pdfs?.romaneio_url ?? null);
    }

    get fechamentoPdfUrl() {
        return caminhoSeguro(this.fechamento?.pdfs?.fechamento_url ?? null);
    }

    get conciliacaoResumo() {
        const c = this.conciliacao;
        if (!c) return null;
        const total = formatarCentavos(c.total_baixado_cents);
        return `${c.baixados} baixado(s) · ${c.em_aberto} em aberto · ${total}`;
    }

    get confirmacoesValidas() {
        return this.fechamentoPedidos.filter((pedido) => this.confirmacaoPedidoValida(pedido)).length;
    }

    get podeConfirmarConciliacao() {
        return this.confirmacoesValidas > 0;
    }

    get explicacaoConciliacao() {
        if (!this.fechamentoPedidos.length) return 'Sem pedidos para conciliar.';
        if (this.confirmacoesValidas === 0) return 'Marque ao menos um pedido como recebido e informe o valor para conciliar.';
        return null;
    }

    get linhasConciliacao() {
        return this.conciliacao?.linhas ?? [];
    }

    /* -- timeline / erros de ação --------------------------------------------- */

    get timeline() {
        return Array.isArray(this.dados?.timeline) ? this.dados.timeline : [];
    }

    get erroAcaoDetalhe() {
        if (!this.erroAcao) return null;
        const e = this.erroAcao;
        if (e.status === 403) {
            if (e.code === 'forbidden_role') {
                return `${e.message} Seu papel atual (${this.papelLabel}) não permite esta ação. Leitura é livre; separar e publicar exigem agente; fechar e conciliar exigem gestor.`;
            }
            return e.message;
        }
        if (e.status === 404) return 'Recurso não encontrado.';
        if (e.status === 409) return `${e.message || 'A carga mudou enquanto você trabalhava.'} Recarregue antes de tentar de novo.`;
        if (e.status === 422 && Array.isArray(e.details?.pendencias)) return e.message;
        const extra = textoDetalhes(e.details);
        return extra && !e.message.includes(extra) ? `${e.message} ${extra}` : e.message;
    }

    get detalhesErroFechamento() {
        const details = this.erroFechamento?.details;
        if (!details || typeof details !== 'object') return null;
        const listaCampos = Array.isArray(details)
            ? details
            : Array.isArray(details.campos)
              ? details.campos
              : null;
        if (listaCampos && listaCampos.some((item) => item && (item.campo || item.field || item.path))) {
            return 'Corrija os campos destacados no caixa.';
        }
        if (Array.isArray(details.avisos)) {
            return details.avisos.filter((aviso) => typeof aviso === 'string').join(' ') || null;
        }
        return textoDetalhes(details);
    }

    formatarDataHora(iso) {
        return formatarDataHora(iso);
    }

    formatarCentavos(cents) {
        return formatarCentavos(cents);
    }

    formatarQuantidade(qtd) {
        return formatarQuantidade(qtd);
    }

    urlSegura(url) {
        return caminhoSeguro(url);
    }

    /* -- carga ---------------------------------------------------------------- */

    @action
    async carregar() {
        this.carregando = true;
        this.erroGlobal = null;
        this.erroAcao = null;
        this.sucessoAcao = null;
        this.errosBloco = {};
        this.conciliacao = null;
        this.mapasFalhos = {};
        try {
            const ctx = await carregarContextoConsole();
            if (ctx) {
                this.ctx = ctx;
                if (ctx.papel) this.papel = ctx.papel;
            }
            this.formSujo = false;
            await this._carregarDados();
            this.sincronizarFormulario();
        } catch (erro) {
            this.erroGlobal = mensagemDeErro(erro);
        } finally {
            this.carregando = false;
        }
    }

    async _carregarDados() {
        if (this.ehPedido) {
            if (!this.idPedido) throw new ErroP41(404, 'not_found', 'Recurso não encontrado.');
            const resultado = await buscarPedidoComplementos({
                orderId: this.idPedido,
                cargaId: this.idCarga,
                ctx: this.ctx,
            });
            this.dados = resultado;
            this.errosBloco = resultado.erros ?? {};
            return;
        }
        if (!this.idCarga) throw new ErroP41(404, 'not_found', 'Recurso não encontrado.');
        const resultado = await buscarCargaComplementos({ id: this.idCarga, ctx: this.ctx });
        this.dados = resultado;
        this.errosBloco = resultado.erros ?? {};
    }

    @action
    async recarregarSilencioso() {
        try {
            await this._carregarDados();
            if (!this.formSujo) this.sincronizarFormulario();
        } catch {
            // Mantém o último estado confirmado pelo servidor; a ação já relatou o erro.
        }
    }

    sincronizarFormulario() {
        const f = this.dados?.fechamento;
        if (!f) {
            this.linhasTexto = {};
            this.conferidos = {};
            this.conferente = '';
            this.observacao = '';
            return;
        }
        const linhas = {};
        for (const linha of LINHAS_DO_CAIXA) {
            linhas[linha.chave] = centavosParaTexto(f?.linhas?.[linha.campo] ?? 0);
        }
        this.linhasTexto = linhas;
        const conferidos = {};
        for (const pedido of f?.pedidos ?? []) {
            conferidos[pedido.order_id] = Boolean(pedido.conferido);
        }
        this.conferidos = conferidos;
        this.conferente = f?.conferente_caixa ?? '';
        this.observacao = f?.observacao ?? '';
        this.errosCampo = {};
        this.erroFechamento = null;
        this.formSujo = false;
    }

    @action
    atualizarBusca(event) {
        this.filtroBusca = event.target.value ?? '';
    }

    @action
    buscarCodigo(event) {
        if (event.key === 'Enter') {
            event.preventDefault();
            const lista = typeof document !== 'undefined' ? document.getElementById('nexus-p41-sep-list') : null;
            const primeiro = lista?.querySelector('li[data-test-p41-item]');
            primeiro?.focus();
        }
    }

    @action
    limparBusca() {
        this.filtroBusca = '';
    }

    @action
    revisarSeparacao(recurso) {
        this.filtroBusca = recurso ? String(recurso) : '';
        if (typeof document !== 'undefined') {
            const campo = document.getElementById('nexus-p41-busca-pedido');
            if (campo && typeof campo.focus === 'function') campo.focus();
        }
    }

    @action
    fecharErroAcao() {
        this.erroAcao = null;
        this.relatoGate = null;
        this.pendenciasGate422 = [];
        this.acaoFalha = null;
    }

    @action
    recarregarPagina() {
        this.erroAcao = null;
        this.relatoGate = null;
        this.pendenciasGate422 = [];
        this.acaoFalha = null;
        this.dialogoConciliarAberto = false;
        this.dialogoPublicarAberto = false;
        this.carregar();
    }

    /* -- separação ------------------------------------------------------------ */

    @action
    async separarItem(item) {
        await this.executarSeparacao('separar', item);
    }

    @action
    async reconferirItem(item) {
        await this.executarSeparacao('reconferir', item);
    }

    @action
    async separarTodos() {
        await this.executarSeparacao('separar_todos', null);
    }

    async executarSeparacao(acao, item) {
        if (!this.podeOperar) {
            this.erroAcao = { status: 403, code: 'forbidden_role', message: 'Ação não permitida para o seu papel.', details: null };
            return;
        }
        const chave = acao === 'separar_todos' ? 'separar_todos' : `${acao}:${item?.order_id}`;
        this.busyKey = chave;
        this.erroAcao = null;
        this.sucessoAcao = null;
        this.acaoFalha = null;
        this.pendenciasGate422 = [];
        try {
            const body = acao === 'separar_todos' ? { acao } : { acao, order_id: item.order_id };
            const resposta = await acaoSeparacao({ id: this.idCarga, body, ctx: this.ctx });
            const painel = resposta?.data;
            if (painel && typeof painel === 'object') {
                this.dados = { ...(this.dados ?? {}), separacao: normalizarSeparacao(painel) };
            }
            const afetados = resposta?.meta?.afetados;
            if (acao === 'reconferir') {
                this.sucessoAcao = 'Reconferência registrada.';
            } else if (acao === 'separar') {
                this.sucessoAcao = '1 pedido separado.';
            } else if (typeof afetados === 'number') {
                this.sucessoAcao = afetados === 1 ? '1 pedido separado.' : `${afetados} pedidos separados.`;
            } else {
                this.sucessoAcao = 'Separação concluída.';
            }
            await this.recarregarSilencioso();
        } catch (erro) {
            this.erroAcao = { ...mensagemDeErro(erro), acao };
            this.acaoFalha = { tipo: 'separacao', acao, item };
        } finally {
            this.busyKey = null;
        }
    }

    /* -- publicação / aviso WhatsApp ------------------------------------------ */

    @action
    abrirDialogoPublicar(event) {
        if (this.gateBloqueado) return;
        if (!this.podeOperar) {
            this.erroAcao = { status: 403, code: 'forbidden_role', message: 'Publicação exige agente ou gestor.', details: null };
            return;
        }
        this.erroAcao = null;
        this.pendenciasGate422 = [];
        this.gatilhoFoco = event?.currentTarget ?? null;
        this.dialogoPublicarAberto = true;
    }

    @action
    cancelarPublicar() {
        if (this.publicando) return;
        this.dialogoPublicarAberto = false;
        this.devolverFoco();
    }

    @action
    async publicarRota() {
        if (this.gateBloqueado) return;
        if (!this.podeOperar) {
            this.erroAcao = { status: 403, code: 'forbidden_role', message: 'Publicação exige agente ou gestor.', details: null };
            return;
        }
        if (!this.publicacao) return;
        this.publicando = true;
        this.erroAcao = null;
        this.sucessoAcao = null;
        this.acaoFalha = null;
        this.pendenciasGate422 = [];
        try {
            const resposta = await publicarCarga({ id: this.idCarga, versao: this.publicacao.versao, ctx: this.ctx });
            if (resposta?.data) {
                this.dados = { ...(this.dados ?? {}), publicacao: normalizarPublicacao(resposta.data) };
            }
            this.dialogoPublicarAberto = false;
            this.sucessoAcao = 'Rota publicada.';
            this.devolverFoco();
            await this.recarregarSilencioso();
        } catch (erro) {
            const e = mensagemDeErro(erro);
            this.erroAcao = e;
            this.dialogoPublicarAberto = false;
            this.devolverFoco();
            this.acaoFalha = Number(e.status) >= 500 ? { tipo: 'publicar' } : null;
            if (e.status === 422) {
                this.pendenciasGate422 = pendenciasDeDetalhes(e.details);
                this.relatoGate = this.pendenciasGate422.length ? null : textoDetalhes(e.details) ?? 'A rota ainda tem pendências para publicar.';
            }
        } finally {
            this.publicando = false;
        }
    }

    @action
    async tentarNovamenteAcao() {
        const falha = this.acaoFalha;
        if (!falha) return;
        this.erroAcao = null;
        this.relatoGate = null;
        if (falha.tipo === 'separacao') {
            await this.executarSeparacao(falha.acao, falha.item);
        } else if (falha.tipo === 'publicar') {
            await this.publicarRota();
        }
    }

    /* -- fechamento / conciliação / PDFs -------------------------------------- */

    @action
    alternarConferido(orderId) {
        if (!this.podeGerir) return;
        this.conferidos = { ...this.conferidos, [orderId]: !this.conferidos[orderId] };
        this.formSujo = true;
        this.errosCampo = { ...this.errosCampo, pedidos: null };
    }

    @action
    atualizarLinha(chave, event) {
        if (!this.podeGerir) return;
        this.linhasTexto = { ...this.linhasTexto, [chave]: event.target.value };
        this.formSujo = true;
        if (this.errosCampo[chave]) {
            const proximo = { ...this.errosCampo };
            delete proximo[chave];
            this.errosCampo = proximo;
        }
    }

    @action
    atualizarConferente(event) {
        if (!this.podeGerir) return;
        this.conferente = event.target.value ?? '';
        this.formSujo = true;
    }

    @action
    atualizarObservacao(event) {
        if (!this.podeGerir) return;
        this.observacao = event.target.value ?? '';
        this.formSujo = true;
    }

    @action
    async salvarFechamento() {
        if (!this.podeGerir) {
            this.erroFechamento = { status: 403, code: 'forbidden_role', message: 'Gravar fechamento exige papel de gestor.', details: null };
            return;
        }
        const linhas = {};
        const erros = {};
        for (const linha of LINHAS_DO_CAIXA) {
            const cents = paraCentavos(this.linhasTexto[linha.chave]);
            if (Number.isNaN(cents)) {
                erros[linha.chave] = 'Informe um valor em reais válido.';
            } else {
                linhas[linha.campo] = cents;
            }
        }
        if (Object.keys(erros).length > 0) {
            this.errosCampo = erros;
            this.erroFechamento = { status: 422, code: 'validation_failed', message: 'Confira os valores das linhas do caixa.', details: null };
            this.focarPrimeiroInvalido();
            return;
        }
        this.erroFechamento = null;
        this.errosCampo = {};
        this.busyKey = 'salvar_fechamento';
        this.sucessoAcao = null;
        this.acaoFalha = null;
        this.pendenciasGate422 = [];
        try {
            const conferidos = (this.fechamentoPedidos ?? [])
                .filter((p) => this.conferidos[p.order_id])
                .map((p) => p.order_id);
            const resposta = await salvarFechamentoApi({
                id: this.idCarga,
                ctx: this.ctx,
                body: {
                    linhas,
                    conferidos,
                    conferente_nome: this.conferente?.trim() || null,
                    observacao: this.observacao?.trim() || null,
                },
            });
            const fechamentoResposta = normalizarFechamento(resposta?.fechamento ?? resposta);
            if (fechamentoResposta) {
                this.dados = { ...(this.dados ?? {}), fechamento: fechamentoResposta };
                this.sincronizarFormulario();
            } else {
                await this.recarregarSilencioso();
            }
            this.sucessoAcao = 'Fechamento gravado.';
            await this.recarregarSilencioso();
        } catch (erro) {
            const e = mensagemDeErro(erro);
            this.erroFechamento = e;
            if (e.status === 422) this.mapearErrosCampos(e.details);
            if (e.status === 409) this.erroFechamento = { ...e, message: 'A carga mudou antes de gravar. Recarregue antes de tentar novamente.' };
        } finally {
            this.busyKey = null;
        }
    }

    mapearErrosCampos(details) {
        const mapa = {};
        const lista = Array.isArray(details) ? details : Array.isArray(details?.campos) ? details.campos : [];
        for (const item of lista) {
            const campo = item?.campo ?? item?.field ?? item?.path;
            const mensagem = item?.mensagem ?? item?.message;
            if (campo && mensagem) mapa[String(campo)] = String(mensagem);
        }
        if (Object.keys(mapa).length > 0) {
            this.errosCampo = mapa;
            this.focarPrimeiroInvalido();
        }
    }

    focarPrimeiroInvalido() {
        if (typeof document === 'undefined') return;
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            const primeiro = document.querySelector('.nexus-p41 [aria-invalid="true"]');
            if (primeiro && typeof primeiro.focus === 'function') {
                if (typeof primeiro.scrollIntoView === 'function') primeiro.scrollIntoView({ block: 'center', inline: 'nearest' });
                primeiro.focus();
            }
        });
    }

    formConciliacao(orderId) {
        return this.confirmacoesForm?.[orderId] ?? { pago: false, valorTexto: '', pagoEm: '', meioPagamento: '', observacao: '' };
    }

    confirmacaoPedidoValida(pedido) {
        const form = this.formConciliacao(pedido.order_id);
        if (!form.pago) return false;
        const cents = paraCentavosConfirmacao(form.valorTexto);
        if (Number.isNaN(cents) || cents <= 0) return false;
        if (form.pagoEm && !/^\d{4}-\d{2}-\d{2}$/.test(form.pagoEm)) return false;
        return true;
    }

    inicializarConfirmacoes() {
        const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
        const forms = {};
        for (const pedido of this.fechamentoPedidos ?? []) {
            forms[pedido.order_id] = {
                pago: false,
                valorTexto: centavosParaTexto(pedido.total_cents),
                pagoEm: hoje,
                meioPagamento: '',
                observacao: '',
            };
        }
        this.confirmacoesForm = forms;
        this.errosConfirmacao = {};
        this.erroConciliacao = null;
        this.erroConciliacaoStatus = null;
    }

    @action
    alternarPagoConciliacao(orderId, event) {
        const pago = Boolean(event?.target?.checked);
        const atual = this.formConciliacao(orderId);
        this.confirmacoesForm = { ...this.confirmacoesForm, [orderId]: { ...atual, pago } };
        if (this.errosConfirmacao?.[orderId]) {
            const proximo = { ...this.errosConfirmacao };
            delete proximo[orderId];
            this.errosConfirmacao = proximo;
        }
        this.erroConciliacao = null;
        this.erroConciliacaoStatus = null;
    }

    @action
    atualizarCampoConciliacao(orderId, campo, event) {
        const valor = event?.target?.value ?? '';
        const atual = this.formConciliacao(orderId);
        this.confirmacoesForm = { ...this.confirmacoesForm, [orderId]: { ...atual, [campo]: valor } };
        if (this.errosConfirmacao?.[orderId]) {
            const proximo = { ...this.errosConfirmacao };
            delete proximo[orderId];
            this.errosConfirmacao = proximo;
        }
        this.erroConciliacao = null;
        this.erroConciliacaoStatus = null;
    }

    validarConfirmacoes() {
        const erros = {};
        const confirmacoes = [];
        for (const pedido of this.fechamentoPedidos ?? []) {
            const form = this.formConciliacao(pedido.order_id);
            if (!form.pago) {
                confirmacoes.push({ order_id: pedido.order_id, pago: false });
                continue;
            }
            const cents = paraCentavosConfirmacao(form.valorTexto);
            if (Number.isNaN(cents) || cents <= 0) {
                erros[pedido.order_id] = 'Informe um valor recebido válido em reais.';
                continue;
            }
            if (form.pagoEm && !/^\d{4}-\d{2}-\d{2}$/.test(form.pagoEm)) {
                erros[pedido.order_id] = 'Informe uma data de pagamento válida.';
                continue;
            }
            confirmacoes.push({
                order_id: pedido.order_id,
                pago: true,
                valor_recebido_cents: cents,
                pago_em: form.pagoEm || null,
                meio_pagamento: form.meioPagamento?.trim() || null,
                observacao: form.observacao?.trim() || null,
            });
        }
        return { erros, confirmacoes };
    }

    focarPrimeiraConfirmacaoInvalida() {
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            const primeiro = typeof document !== 'undefined' ? document.querySelector('.nexus-p41-modal [aria-invalid="true"]') : null;
            if (primeiro && typeof primeiro.focus === 'function') {
                if (typeof primeiro.scrollIntoView === 'function') primeiro.scrollIntoView({ block: 'center', inline: 'nearest' });
                primeiro.focus();
            }
        });
    }

    @action
    prepararDialogHost() {
        if (typeof document === 'undefined') return;
        if (!this._dialogHost || !this._dialogHost.isConnected) {
            const host = document.createElement('div');
            host.className = 'nexus-p41-dialog-host';
            host.setAttribute('data-test-p41-dialog-host', '');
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

    @action
    abrirDialogoConciliar(event) {
        if (!this.podeGerir) {
            this.erroAcao = { status: 403, code: 'forbidden_role', message: 'Conciliar exige papel de gestor.', details: null };
            return;
        }
        if (!this.fechamentoPedidos.length) {
            this.erroAcao = { status: 422, code: 'validation_failed', message: 'Sem pedidos para conciliar.', details: null };
            return;
        }
        this.erroAcao = null;
        this.inicializarConfirmacoes();
        this.gatilhoFoco = event?.currentTarget ?? null;
        this.dialogoConciliarAberto = true;
    }

    @action
    cancelarConciliar() {
        if (this.busyKey === 'conciliar') return;
        this.erroAcao = null;
        this.erroConciliacao = null;
        this.erroConciliacaoStatus = null;
        this.dialogoConciliarAberto = false;
        this.devolverFoco();
    }

    @action
    async confirmarConciliar() {
        if (!this.podeGerir) {
            this.dialogoConciliarAberto = false;
            this.erroAcao = { status: 403, code: 'forbidden_role', message: 'Conciliar exige papel de gestor.', details: null };
            return;
        }
        const { erros, confirmacoes } = this.validarConfirmacoes();
        if (Object.keys(erros).length > 0) {
            this.errosConfirmacao = erros;
            this.erroConciliacao = 'Confira as confirmações de recebimento.';
            this.erroConciliacaoStatus = 422;
            this.focarPrimeiraConfirmacaoInvalida();
            return;
        }
        if (!confirmacoes.some((c) => c.pago)) {
            this.erroConciliacao = 'Marque ao menos um pedido como recebido e informe o valor para conciliar.';
            this.erroConciliacaoStatus = 422;
            return;
        }
        this.busyKey = 'conciliar';
        this.erroAcao = null;
        this.sucessoAcao = null;
        this.erroConciliacao = null;
        this.erroConciliacaoStatus = null;
        try {
            const resposta = await conciliarCargaApi({ id: this.idCarga, confirmacoes, ctx: this.ctx });
            const conciliacao = normalizarConciliacao(resposta);
            this.conciliacao = conciliacao;
            this.dialogoConciliarAberto = false;
            this.sucessoAcao = conciliacao && conciliacao.baixados > 0 ? 'Fechamento conciliado.' : 'Conciliação sem baixa: nenhum pedido baixado.';
            this.devolverFoco();
            await this.recarregarSilencioso();
        } catch (erro) {
            const e = mensagemDeErro(erro);
            this.erroConciliacaoStatus = e.status;
            if (e.status === 409) this.erroConciliacao = 'A carga mudou antes de conciliar. Recarregue antes de tentar novamente.';
            else if (e.status === 403) this.erroConciliacao = `${e.message} Seu papel atual (${this.papelLabel}) não permite conciliar.`;
            else if (e.status === 422) this.erroConciliacao = textoDetalhes(e.details) || e.message;
            else this.erroConciliacao = e.message;
        } finally {
            this.busyKey = null;
        }
    }

    @action
    focarModal(element) {
        if (!element || typeof element.querySelector !== 'function') return;
        const primeiro = element.querySelector('button.is-primary:not([disabled]), input:not([disabled]), button:not([disabled])');
        if (primeiro && typeof primeiro.focus === 'function') primeiro.focus();
    }

    devolverFoco() {
        next(() => {
            if (this.isDestroyed || this.isDestroying) return;
            const alvo = this.gatilhoFoco;
            if (alvo && alvo.isConnected && !alvo.disabled && typeof alvo.focus === 'function') {
                alvo.focus();
                this.gatilhoFoco = null;
                return;
            }
            const status = typeof document !== 'undefined' ? document.querySelector('.nexus-p41 [data-test-p41-status]') : null;
            if (status && typeof status.focus === 'function') {
                status.setAttribute('tabindex', '-1');
                status.focus();
            }
            this.gatilhoFoco = null;
        });
    }

    @action
    tratarTecladoModal(event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            if (this.dialogoConciliarAberto) this.cancelarConciliar();
            else if (this.dialogoPublicarAberto) this.cancelarPublicar();
            return;
        }
        if (event.key !== 'Tab') return;
        const modal = event.currentTarget;
        if (!modal || typeof modal.querySelectorAll !== 'function') return;
        const focaveis = [...modal.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((el) => el.getClientRects().length > 0);
        if (focaveis.length === 0) {
            event.preventDefault();
            return;
        }
        const primeiro = focaveis[0];
        const ultimo = focaveis[focaveis.length - 1];
        const atual = document.activeElement;
        if (event.shiftKey && (atual === primeiro || !modal.contains(atual))) {
            event.preventDefault();
            ultimo.focus();
        } else if (!event.shiftKey && (atual === ultimo || !modal.contains(atual))) {
            event.preventDefault();
            primeiro.focus();
        }
    }

    @action
    abrirPdf(tipo) {
        this.erroPdf = null;
        if (this.pdfBusy) return;
        const url = tipo === 'romaneio' ? this.romaneioUrl : this.fechamentoPdfUrl;
        if (!url) {
            this.erroPdf = 'Não foi possível gerar o PDF. Tente de novo.';
            return;
        }
        this.pdfBusy = tipo;
        try {
            if (typeof window !== 'undefined') {
                const janela = window.open(url, '_blank', 'noopener,noreferrer');
                if (!janela) this.erroPdf = 'Não foi possível gerar o PDF. Tente de novo.';
            }
        } catch {
            this.erroPdf = 'Não foi possível gerar o PDF. Tente de novo.';
        }
        setTimeout(() => {
            if (!this.isDestroyed) this.pdfBusy = null;
        }, 600);
    }
}
