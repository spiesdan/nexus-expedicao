import { setDefaultOptions } from 'date-fns';
import ptBR from 'date-fns/locale/pt-BR';

/**
 * O console Expedição opera em pt-BR: fixa o locale padrão do date-fns para
 * que formatações de data em helpers, modelos e extensões saiam em português.
 */
export function initialize() {
    setDefaultOptions({ locale: ptBR });
}

export default {
    name: 'date-fns-locale',
    initialize,
};
