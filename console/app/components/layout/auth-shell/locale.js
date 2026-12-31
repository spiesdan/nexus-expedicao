/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P3.2, ver MODIFICATIONS.md). */
// Subclasse explícita para o template co-localizado de mesmo nome (o Ember exige
// subclasse do componente do addon para associar o template do app).
import Base from '@fleetbase/ember-ui/components/layout/auth-shell/locale';

export default class MarcaAuthShellLocale extends Base {
    // P3.2 — só pt-BR: evita o catálogo en-US (nomes do fornecedor fora da atribuição legal)
    // e o hint em inglês no seletor; mesmas classes/estrutura do componente upstream.
    get languageOptions() {
        return [{ value: 'pt-BR', label: 'Português (Brasil)', hint: null, lang: 'pt-BR' }];
    }

    get currentLocale() {
        return 'pt-BR';
    }
}
