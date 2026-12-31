/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P3.2, ver MODIFICATIONS.md). */
import ApplicationAdapter from './application';
import { aplicarMarca } from '../utils/marca';

/*
 * P3.2 — a marca do console vem do contexto same-origin do BFF Nexus
 * (GET /api/v1/expedicao/console/context, cookie opaco `nexus_session`), não mais de
 * `/settings/branding` (endpoint legado do Fleetbase). O adaptador normaliza o
 * sub-objeto `marca` do contrato P3.1 para o modelo Brand consumido pelo shell:
 * `marca{nome, logo_claro, logo_escuro, favicon, ...}`. Sem contexto/marca, o
 * modelo fica sem atributos e os componentes caem em "Expedição" (nunca no fornecedor).
 * Escritas continuam no endpoint legado até o BFF expor o contrato de edição.
 */
export default class BrandAdapter extends ApplicationAdapter {
    urlForFindRecord() {
        return '/api/v1/expedicao/console/context';
    }

    urlForUpdateRecord() {
        return `${this.host}/${this.namespace}/settings/branding`;
    }

    urlForCreateRecord() {
        return `${this.host}/${this.namespace}/settings/branding`;
    }

    normalizeResponse(store, primaryModelClass, payload, id, requestType) {
        if (requestType === 'findRecord') {
            const marca = payload && typeof payload === 'object' && payload.marca && typeof payload.marca === 'object' ? payload.marca : {};
            // P3.2 — paleta de marca por org, favicon e título saem do mesmo contexto P3.1.
            aplicarMarca(payload && typeof payload === 'object' && payload.marca ? payload.marca : null);
            const text = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);
            return {
                data: {
                    id: String(id ?? '1'),
                    type: primaryModelClass.modelName,
                    attributes: {
                        uuid: null,
                        logo_uuid: null,
                        icon_uuid: null,
                        default_theme: null,
                        nome: text(marca.nome),
                        display_name: text(marca.nome) || text(marca.display_name),
                        logo_claro: text(marca.logo_claro),
                        logo_escuro: text(marca.logo_escuro),
                        favicon: text(marca.favicon),
                        logo_url: text(marca.logo_claro) || text(marca.logo_url),
                        icon_url: text(marca.logo_escuro) || text(marca.icon_url),
                    },
                },
            };
        }
        return super.normalizeResponse(store, primaryModelClass, payload, id, requestType);
    }
}
