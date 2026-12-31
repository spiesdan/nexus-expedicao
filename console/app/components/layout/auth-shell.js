/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P3.2, ver MODIFICATIONS.md). */
// Override do template co-localizado em console/app/components/layout/auth-shell.hbs
// (origem @fleetbase/ember-ui@0.5.0, AGPL na zona): o Ember exige uma subclasse
// explícita para associar o template do app a um componente que o addon reexporta.
// Só o rodapé legal/labels PT-BR mudam; estrutura, classes e comportamento são os do upstream.
import Base from '@fleetbase/ember-ui/components/layout/auth-shell';

export default class MarcaAuthShell extends Base {}
