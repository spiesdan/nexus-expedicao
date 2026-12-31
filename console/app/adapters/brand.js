/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P3.2, ver MODIFICATIONS.md). */
import ApplicationAdapter from './application';

/*
 * P3.2 — a marca do console vem do contexto same-origin do BFF Nexus
 * (GET /api/v1/expedicao/console/context, cookie opaco `nexus_session`), não mais de
 * `/settings/branding` (endpoint legado do Fleetbase). A normalização do sub-objeto
 * `marca` para o modelo Brand e a aplicação da paleta/favicon/título ficam no serializer
 * `brand` (Ember Data 4.12 normaliza no serializer). Escritas continuam no endpoint
 * legado até o BFF expor o contrato de edição.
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
}
