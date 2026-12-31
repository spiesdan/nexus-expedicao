/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P3.2, ver MODIFICATIONS.md). */
import ApplicationSerializer from '@fleetbase/ember-core/serializers/application';
import { EmbeddedRecordsMixin } from '@ember-data/serializer/rest';
import { aplicarMarca } from '../utils/marca';

/*
 * P3.2 — a marca do console vem do contexto same-origin do BFF Nexus
 * (GET /api/v1/expedicao/console/context), não mais de `/settings/branding` (endpoint
 * legado do Fleetbase; o adaptador `brand` só troca a URL do findRecord). O payload do
 * contexto não é JSON:API: `{ marca{nome, logo_claro, logo_escuro, favicon, rampa_accent,
 * ...}, build, ... }`. Aqui normalizamos o sub-objeto `marca` para o modelo Brand que o
 * shell consome e aplicamos a paleta/favicon/título (utils/marca). Sem contexto/marca, o
 * modelo fica sem atributos e os componentes caem em "Expedição" (nunca no fornecedor).
 */
export default class BrandSerializer extends ApplicationSerializer.extend(EmbeddedRecordsMixin) {
    normalizeResponse(store, primaryModelClass, payload, id, requestType) {
        if (requestType === 'findRecord' && payload && typeof payload === 'object' && 'marca' in payload) {
            const marca = payload.marca && typeof payload.marca === 'object' ? payload.marca : {};
            // P3.2 — paleta de marca por org, favicon e título saem do mesmo contexto P3.1.
            aplicarMarca(payload.marca && typeof payload.marca === 'object' ? payload.marca : null);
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
