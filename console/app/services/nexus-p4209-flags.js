/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P4.2-09 UI — flag do rail de Configurações). */
import Service from '@ember/service';
import { tracked } from '@glimmer/tracking';
import { P4209_BFF_BASE, caminhoSeguro } from '../utils/nexus-p42-09';

const FLAG_RELATORIOS = 'p4_2_09_relatorios_settings';

/**
 * Estado reativo da flag `p4_2_09_relatorios_settings` para o rail de
 * Configurações: o item "Análises" só aparece quando a flag da organização
 * está ativa (default false). A rota direta continua existindo e responde
 * com o estado explicativo S-12 quando o módulo está desligado.
 *
 * Carrega sob demanda pelo BFF same-origin (`GET /flags`), sem segredo; o
 * componente de Configurações sincroniza o estado ao carregar/alternar flags.
 */
export default class NexusP4209FlagsService extends Service {
    @tracked relatoriosAtivo = false;
    _carregado = false;
    _carregando = null;

    garantirCarregamento() {
        if (this._carregado || this._carregando) return;
        this._carregando = Promise.resolve().then(() => this._carregar());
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
            // mantém o item oculto (default false)
        } finally {
            this._carregado = true;
            this._carregando = null;
        }
    }

    sincronizar(lista) {
        if (!Array.isArray(lista)) return;
        const item = lista.find((flag) => flag && flag.flag === FLAG_RELATORIOS);
        this.relatoriosAtivo = Boolean(item?.habilitada);
    }

    atualizarFlag(flag, habilitada) {
        if (flag === FLAG_RELATORIOS) this.relatoriosAtivo = Boolean(habilitada);
    }
}
