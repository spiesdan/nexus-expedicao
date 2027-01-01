import { registerSettingsScope } from '@fleetbase/ember-ui/utils/settings-page';

/**
 * The organization's settings and the user's account are settings pages that
 * belong to no dock module: on the canvas they open as settings pages (B1),
 * each in its own window, and the dock's settings rail lists their pages,
 * extension pages (`console:settings`, `console:account`) included.
 *
 * System admin is not exposed by the Nexus console (P3.2): its scope, pages
 * and routes were removed — the BFF is the authority.
 */

/** A registered menu item as a rail page on its `virtual` route; panel items carry the panel's title as their group. */
function virtualPage(route, item, group = null) {
    return { id: `${route}:${item.slug}:${item.view ?? ''}`, title: item.title, icon: item.icon, route, slug: item.slug, view: item.view, group };
}

/** Extensions' pages in `index` order, as registered where two share one; a page without an index comes after those with one. */
export function byIndex(items) {
    const rank = (item) => (Number.isFinite(Number(item?.index)) && item?.index !== null ? Number(item.index) : Infinity);
    return items
        .map((item, position) => ({ item, position }))
        .sort((a, b) => rank(a.item) - rank(b.item) || a.position - b.position)
        .map(({ item }) => item);
}

function registryPages(appInstance, registry, route) {
    const menuService = appInstance.lookup('service:universe/menu-service');
    const items = byIndex((menuService.getMenuItems(registry) || []).filter((item) => !item._isPanelItem)).map((item) => virtualPage(route, item));
    const panels = (menuService.getMenuPanels(registry) || []).flatMap((panel) => (panel.items || []).map((item) => virtualPage(route, item, panel.title)));
    return [...items, ...panels];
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
                { id: 'organization', title: intl.t('common.organization'), route: 'console.settings.index', icon: 'building' },
                { id: 'auth', title: intl.t('common.authentication'), route: 'console.settings.auth', icon: 'key' },
                { id: 'notifications', title: intl.t('common.notifications'), route: 'console.settings.notifications', icon: 'bell' },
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
            return [...pages, ...registryPages(appInstance, 'console:settings', 'console.settings.virtual')];
        },
    });

    registerSettingsScope('console.account', {
        get title() {
            return intl.t('common.account');
        },
        pages: () => [
            { id: 'profile', title: intl.t('common.profile'), route: 'console.account.index', icon: 'user' },
            { id: 'auth', title: intl.t('console.account-auth.page-title'), route: 'console.account.auth', icon: 'key' },
            ...registryPages(appInstance, 'console:account', 'console.account.virtual'),
        ],
    });

    // P3.2 (segurança): o escopo admin e o registro de rotas admin/2FA/orgs saíram do
    // console (o BFF é a autoridade); ficam apenas os escopos de conta e configurações.
}

export default {
    name: 'register-settings-scopes',
    after: 'load-extensions',
    initialize,
};
