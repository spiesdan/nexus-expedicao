/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P3.2, ver MODIFICATIONS.md). */
import { aplicarMarcaDoContextoGlobal } from '../utils/marca';

/**
 * P3.2 — aplica a marca de `window.__NEXUS_CONTEXT__` (quando o BFF entrega o contexto
 * no HTML inicial) antes do primeiro render do app, evitando flash de paleta/título.
 * O adaptador `brand` reaplica a mesma marca quando busca GET /console/context.
 */
export function initialize() {
    aplicarMarcaDoContextoGlobal();
}

export default { name: 'marca', initialize };
