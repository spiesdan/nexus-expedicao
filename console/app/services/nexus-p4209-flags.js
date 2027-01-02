/* Modificado/adicionado pela Expedição Nexus em 2027-01-01 (P4.2-08 UI — flags reativas do rail e do menu). */
import Service from '@ember/service';
import { tracked } from '@glimmer/tracking';
import { getOwner } from '@ember/application';
import { P4209_BFF_BASE, caminhoSeguro } from '../utils/nexus-p42-09';
import { sincronizarMenuEquipe } from '../utils/nexus-equipe-menu';
import { sincronizarMenuPedidos } from '../utils/nexus-pedidos-menu';
import { sincronizarMenuCargas } from '../utils/nexus-cargas-menu';

const FLAG_RELATORIOS = 'p4_2_09_relatorios_settings';
const FLAG_RASTREIO = 'p4_2_08_rastreio';
const FLAG_TURNOS = 'p4_2_04_turnos';

/**
 * Estado reativo das flags de módulo usadas pelo rail de Configurações e pelo
 * menu do console:
 * - `p4_2_09_relatorios_settings` → item "Análises";
 * - `p4_2_08_rastreio` → item "Operação ao vivo";
 * - `p4_2_04_turnos` → bloco "Equipe" › item "Turnos e horas" (P4.2-04).
 * Todas nascem desligadas (default false): o item só aparece quando a flag da
 * organização está ativa. A rota direta continua existindo e mostra o estado
 * explicativo S-12 quando o módulo está desligado.
 *
 * Carrega sob demanda pelo BFF same-origin (`GET /flags`), sem segredo; o
 * componente de Configurações sincroniza o estado ao carregar/alternar flags.
 */
export default class NexusP4209FlagsService extends Service {
    @tracked relatoriosAtivo = false;
    @tracked rastreioAtivo = false;
    @tracked turnosAtivo = false;
    _carregado = false;
    _carregando = null;

    garantirCarregamento() {
        if (this._carregado) {
            this._sincronizarMenu();
            return Promise.resolve();
        }
        if (this._carregando) return this._carregando;
        this._carregando = Promise.resolve().then(() => this._carregar());
        return this._carregando;
    }

    recarregar() {
        this._carregado = false;
        this._carregando = null;
        return this.garantirCarregamento();
    }

    _sincronizarMenu() {
        try {
            sincronizarMenuEquipe(getOwner(this), this.turnosAtivo);
        } catch {
            // menu ausente: rota direta continua protegida pelo S-12
        }
        try {
            // P4.3 Fase 1: "Pedidos" é função central (sem flag); a autorização é do BFF.
            sincronizarMenuPedidos(getOwner(this));
        } catch {
            // menu ausente: rota direta continua existindo
        }
        try {
            // Cargas F1 leitura: liberada na mesma janela do BFF Recorte 1 (sem flag).
            sincronizarMenuCargas(getOwner(this));
        } catch {
            // menu ausente: rota direta continua existindo
        }
    }

    async _carregar() {
        try {
            const url = caminhoSeguro(`${P4209_BFF_BASE}/flags`);
            if (!url) return;
            const resposta = await fetch(url, {
                credentials: 'same-origin',
                cache: 'no-store',
                headers: { Accept: 'application/json' },
            });
            if (!resposta.ok) return;
            const corpo = await resposta.json();
            this.sincronizar(corpo?.data ?? corpo);
        } catch {
            // mantém os itens ocultos (default false)
        } finally {
            this._carregado = true;
            this._carregando = null;
            this._sincronizarMenu();
        }
    }

    sincronizar(lista) {
        if (!Array.isArray(lista)) return;
        const relatorios = lista.find((flag) => flag && flag.flag === FLAG_RELATORIOS);
        this.relatoriosAtivo = Boolean(relatorios?.habilitada);
        const rastreio = lista.find((flag) => flag && flag.flag === FLAG_RASTREIO);
        this.rastreioAtivo = Boolean(rastreio?.habilitada);
        const turnos = lista.find((flag) => flag && flag.flag === FLAG_TURNOS);
        this.turnosAtivo = Boolean(turnos?.habilitada);
        this._sincronizarMenu();
    }

    atualizarFlag(flag, habilitada) {
        if (flag === FLAG_RELATORIOS) this.relatoriosAtivo = Boolean(habilitada);
        if (flag === FLAG_RASTREIO) this.rastreioAtivo = Boolean(habilitada);
        if (flag === FLAG_TURNOS) {
            this.turnosAtivo = Boolean(habilitada);
            this._sincronizarMenu();
        }
    }
}
