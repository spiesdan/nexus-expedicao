/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (rail de Configurações só com páginas Nexus; módulos por flag). */
import { registerSettingsScope } from '@fleetbase/ember-ui/utils/settings-page';

/**
 * O rail de Configurações do console novo só lista páginas Nexus com BFF
 * same-origin (Design C-07):
 * - "Expedição" é sempre acessível (viewer lê; manager altera);
 * - "Operação ao vivo" só com `p4_2_08_rastreio` ativa;
 * - "Análises" só com `p4_2_09_relatorios_settings` ativa;
 * - as páginas stock do escopo `console.settings` (Organização, Autenticação,
 *   Notificações), `console.account` e extensões ficam fora do rail e da busca
 *   (e a guarda de rotas as desvia para "Use o console atual").
 */

/**
 * Orders items by `index`, keeping registration order for ties and putting
 * items without a numeric index last. Mantido exportado porque o teste unit
 * do initializer (QUnit) o importa; o rail Nexus não usa mais páginas de
 * extensão.
 */
export function byIndex(items) {
    const rank = (item) => (Number.isFinite(Number(item?.index)) && item?.index !== null ? Number(item.index) : Infinity);
    return items
        .map((item, position) => ({ item, position }))
        .sort((a, b) => rank(a.item) - rank(b.item) || a.position - b.position)
        .map(({ item }) => item);
}

export function initialize(appInstance) {
    const intl = appInstance.lookup('service:intl');
    // The menu service is looked up when the rail reads its pages, never here: looking it up now builds the
    // universe services before `set-application-instance` runs, and ember-core then patches engine booting on
    // the wrong owner, so every engine entered by a full page load boots without its service dependencies.

    registerSettingsScope('console.settings', {
        // Read on every render, so they follow the locale.
        get title() {
            return intl.t('common.organization');
        },
        pages: () => {
            const pages = [
                { id: 'expedicao', title: 'Expedição', route: 'console.settings.expedicao', icon: 'gear' },
            ];
            const flagsService = appInstance.lookup('service:nexus-p4209-flags');
            if (flagsService) {
                flagsService.garantirCarregamento?.();
                if (flagsService.rastreioAtivo) {
                    pages.push({ id: 'operacao-ao-vivo', title: 'Operação ao vivo', route: 'console.settings.operacao-ao-vivo', icon: 'satellite-dish' });
                }
                if (flagsService.relatoriosAtivo) {
                    pages.push({ id: 'analises', title: 'Análises', route: 'console.settings.analises', icon: 'chart-column' });
                }
            }
            return pages;
        },
    });

    registerSettingsScope('console.account', {
        get title() {
            return intl.t('common.account');
        },
        pages: () => [],
    });

    // P3.2 (segurança): o escopo admin e o registro de rotas admin/2FA/orgs saíram do
    // console (o BFF é a autoridade); ficam apenas os escopos de conta e configurações.
}

export default {
    name: 'register-settings-scopes',
    after: 'load-extensions',
    initialize,
};
