/* Modificado/adicionado pela Expedição Nexus em 2026-12-30 (ver MODIFICATIONS.md). */
/**
 * P3.0: engines/registry de runtime externos desligados (C-02/C-09).
 * O console carrega apenas o build fixado desta zona; nenhum manifesto
 * ~registry/v1/engines/runtime e buscado.
 *
 * O default export precisa carregar `initialize`: o Ember executa
 * `initializer.initialize(app)` em runInitializers (sem ele o boot quebra com
 * "TypeError: t.initialize is not a function").
 */
export function initialize() {}

export default {
    name: 'load-runtime-engines',
    initialize,
};
