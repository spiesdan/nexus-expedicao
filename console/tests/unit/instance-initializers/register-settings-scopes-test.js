/* Modificado/adicionado pela Expedição Nexus em 2027-01-02 (rail de Configurações só com páginas Nexus). */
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

    test('the organization’s settings: only Nexus pages, modules gated by their flags', function (assert) {
        // Extensões/stock não entram mais no rail (C-07), mesmo se registradas.
        this.menuItems['console:settings'] = [
            { title: 'Billing', slug: 'billing', view: 'plans', icon: 'credit-card', index: 2 },
            { title: 'Licenses', slug: 'licenses', icon: 'id-card', index: 1 },
        ];
        this.menuPanels['console:settings'] = [{ title: 'Portal', items: [{ title: 'Customer portal', slug: 'portal', view: 'general', icon: 'store' }] }];

        initialize(this.appInstance);
        const scope = settingsScopeOf('console.settings.index');

        assert.strictEqual(scope.route, 'console.settings');
        assert.strictEqual(scope.title, 't(common.organization)');
        assert.deepEqual(
            scope.pages.map((page) => [page.id, page.title, page.route]),
            [['expedicao', 'Expedição', 'console.settings.expedicao']]
        );
        assert.true(this.p4209Flags.garantiu, 'o rail pede o carregamento da flag da organização');
        for (const stock of ['organization', 'auth', 'notifications', 'profile']) {
            assert.notOk(
                scope.pages.some((page) => page.id === stock || page.route === `console.settings.${stock}` || page.route === `console.account.${stock}`),
                `${stock} (stock) fica fora do rail`
            );
        }
        assert.notOk(scope.pages.some((page) => page.route === 'console.settings.analises'));
        assert.notOk(scope.pages.some((page) => page.route === 'console.settings.operacao-ao-vivo'));

        this.p4209Flags.relatoriosAtivo = true;
        const scopeComFlag = settingsScopeOf('console.settings.index');
        assert.deepEqual(
            scopeComFlag.pages.map((page) => [page.id, page.route]),
            [
                ['expedicao', 'console.settings.expedicao'],
                ['analises', 'console.settings.analises'],
            ],
            'com a flag ativa, Análises entra no rail'
        );
        assert.false(reportsDrafts('console.settings.index'));

        this.p4209Flags.rastreioAtivo = true;
        const scopeComRastreio = settingsScopeOf('console.settings.index');
        assert.deepEqual(
            scopeComRastreio.pages.map((page) => [page.id, page.title, page.route]),
            [
                ['expedicao', 'Expedição', 'console.settings.expedicao'],
                ['operacao-ao-vivo', 'Operação ao vivo', 'console.settings.operacao-ao-vivo'],
                ['analises', 'Análises', 'console.settings.analises'],
            ],
            'com a flag de rastreio ativa, Operação ao vivo entra antes de Análises'
        );
        this.p4209Flags.rastreioAtivo = false;
        this.p4209Flags.relatoriosAtivo = false;
        assert.notOk(scope.pages.some((page) => page.route === 'console.settings.two-fa'));
    });

    test('the account scope lists no pages (stock account fica fora do rail e da busca)', function (assert) {
        initialize(this.appInstance);
        const scope = settingsScopeOf('console.account.index');

        assert.strictEqual(scope.title, 't(common.account)');
        assert.deepEqual(scope.pages, []);
    });

    test('the System admin scope is not registered', function (assert) {
        initialize(this.appInstance);
        assert.strictEqual(settingsScopeOf('console.admin.virtual'), null);
        assert.strictEqual(settingsScopeOf('console.admin.organizations'), null);
    });
});
