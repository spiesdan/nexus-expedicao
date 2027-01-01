import { module, test } from 'qunit';
import { setupTest } from '@fleetbase/console/tests/helpers';
import { initialize, byIndex } from '@fleetbase/console/instance-initializers/register-settings-scopes';
import { settingsScopeOf, reportsDrafts } from '@fleetbase/ember-ui/utils/settings-page';

/**
 * The scopes are module state in ember-ui, so each test registers them against a stand-in
 * application instance and puts the test owner's back when it is done.
 */
module('Unit | Instance Initializer | register-settings-scopes', function (hooks) {
    setupTest(hooks);

    hooks.beforeEach(function () {
        const self = this;
        this.menuItems = {};
        this.menuPanels = {};
        this.p4209Flags = { relatoriosAtivo: false, rastreioAtivo: false, garantiu: false, garantirCarregamento() { this.garantiu = true; } };
        this.services = {
            'service:intl': { t: (key) => `t(${key})` },
            'service:universe/menu-service': {
                getMenuItems: (registry) => self.menuItems[registry],
                getMenuPanels: (registry) => self.menuPanels[registry],
            },
            'service:nexus-p4209-flags': this.p4209Flags,
        };
        this.lookups = [];
        this.appInstance = {
            lookup: (name) => {
                this.lookups.push(name);
                return this.services[name];
            },
        };
    });

    hooks.afterEach(function () {
        initialize(this.owner);
    });

    test('byIndex orders by index, keeps registration order for ties, and puts pages without one last', function (assert) {
        const items = [
            { id: 'none' },
            { id: 'two', index: 2 },
            { id: 'null', index: null },
            { id: 'one-a', index: '1' },
            { id: 'word', index: 'first' },
            { id: 'one-b', index: 1 },
            { id: 'zero', index: 0 },
        ];
        assert.deepEqual(
            byIndex(items).map((item) => item.id),
            ['zero', 'one-a', 'one-b', 'two', 'none', 'null', 'word']
        );
        assert.deepEqual(byIndex([]), []);
    });

    test('only the intl service is looked up at boot', function (assert) {
        initialize(this.appInstance);
        assert.deepEqual(this.lookups, ['service:intl']);
    });

    test('the organization’s settings: its pages, then extensions’ items and panels', function (assert) {
        this.menuItems['console:settings'] = [
            { title: 'Billing', slug: 'billing', view: 'plans', icon: 'credit-card', index: 2 },
            { title: 'Panel item', slug: 'panel', _isPanelItem: true },
            { title: 'Licenses', slug: 'licenses', icon: 'id-card', index: 1 },
        ];
        this.menuPanels['console:settings'] = [{ title: 'Portal', items: [{ title: 'Customer portal', slug: 'portal', view: 'general', icon: 'store' }] }, { title: 'Empty' }];

        initialize(this.appInstance);
        const scope = settingsScopeOf('console.settings.index');

        assert.strictEqual(scope.route, 'console.settings');
        assert.strictEqual(scope.title, 't(common.organization)');
        assert.deepEqual(
            scope.pages.map((page) => [page.id, page.title, page.route]),
            [
                ['organization', 't(common.organization)', 'console.settings.index'],
                ['auth', 't(common.authentication)', 'console.settings.auth'],
                ['notifications', 't(common.notifications)', 'console.settings.notifications'],
                ['expedicao', 'Expedição', 'console.settings.expedicao'],
                ['console.settings.virtual:licenses:', 'Licenses', 'console.settings.virtual'],
                ['console.settings.virtual:billing:plans', 'Billing', 'console.settings.virtual'],
                ['console.settings.virtual:portal:general', 'Customer portal', 'console.settings.virtual'],
            ]
        );
        assert.true(this.p4209Flags.garantiu, 'o rail pede o carregamento da flag da organização');
        assert.notOk(
            scope.pages.some((page) => page.route === 'console.settings.analises'),
            'Análises fica fora do rail enquanto a flag p4_2_09_relatorios_settings está desligada'
        );
        assert.notOk(
            scope.pages.some((page) => page.route === 'console.settings.operacao-ao-vivo'),
            'Operação ao vivo fica fora do rail enquanto a flag p4_2_08_rastreio está desligada'
        );

        this.p4209Flags.relatoriosAtivo = true;
        const scopeComFlag = settingsScopeOf('console.settings.index');
        assert.deepEqual(
            scopeComFlag.pages.map((page) => [page.id, page.route]),
            [
                ['organization', 'console.settings.index'],
                ['auth', 'console.settings.auth'],
                ['notifications', 'console.settings.notifications'],
                ['expedicao', 'console.settings.expedicao'],
                ['analises', 'console.settings.analises'],
                ['console.settings.virtual:licenses:', 'console.settings.virtual'],
                ['console.settings.virtual:billing:plans', 'console.settings.virtual'],
                ['console.settings.virtual:portal:general', 'console.settings.virtual'],
            ],
            'com a flag ativa, Análises entra no rail antes das extensões'
        );
        assert.deepEqual(scope.pages[4], {
            id: 'console.settings.virtual:licenses:',
            title: 'Licenses',
            icon: 'id-card',
            route: 'console.settings.virtual',
            slug: 'licenses',
            view: undefined,
            group: null,
        });
        assert.strictEqual(scope.pages[6].group, 'Portal', 'a panel’s items carry its title');
        assert.false(reportsDrafts('console.settings.index'));

        this.p4209Flags.rastreioAtivo = true;
        const scopeComRastreio = settingsScopeOf('console.settings.index');
        assert.deepEqual(
            scopeComRastreio.pages.slice(4, 7).map((page) => [page.id, page.title, page.route]),
            [
                ['operacao-ao-vivo', 'Operação ao vivo', 'console.settings.operacao-ao-vivo'],
                ['analises', 'Análises', 'console.settings.analises'],
                ['console.settings.virtual:licenses:', 'Licenses', 'console.settings.virtual'],
            ],
            'com a flag de rastreio ativa, Operação ao vivo entra antes de Análises'
        );
        this.p4209Flags.rastreioAtivo = false;
        this.p4209Flags.relatoriosAtivo = false;
        assert.notOk(
            scope.pages.some((page) => page.route === 'console.settings.two-fa'),
            'the removed 2FA route is not listed'
        );
    });

    test('the account: its pages, and none from extensions when there are none', function (assert) {
        initialize(this.appInstance);
        const scope = settingsScopeOf('console.account.index');

        assert.strictEqual(scope.title, 't(common.account)');
        assert.deepEqual(
            scope.pages.map((page) => [page.id, page.title, page.route]),
            [
                ['profile', 't(common.profile)', 'console.account.index'],
                ['auth', 't(console.account-auth.page-title)', 'console.account.auth'],
            ]
        );
        assert.notOk(
            scope.pages.some((page) => page.route === 'console.account.organizations'),
            'the removed organizations route is not listed'
        );
    });

    test('the System admin scope is not registered', function (assert) {
        initialize(this.appInstance);
        assert.strictEqual(settingsScopeOf('console.admin.virtual'), null);
        assert.strictEqual(settingsScopeOf('console.admin.organizations'), null);
    });
});
