import { module, test } from 'qunit';
import { setupTest } from '@fleetbase/console/tests/helpers';

/**
 * Other tests stub the router or look route classes up directly, so a route that
 * exists as a file but is missing from router.map.js passes everything and only
 * fails in the browser. These assertions run against the real, generated map.
 */
module('Unit | Router', function (hooks) {
    setupTest(hooks);

    // The public router service only resolves names once the app has booted and
    // transitioned; asking the route map directly is the point of this test.
    /* eslint-disable ember/no-private-routing-service */
    function hasRoute(owner, name) {
        const router = owner.lookup('router:main');
        router.setupRouter();
        return router._routerMicrolib.hasRoute(name);
    }
    /* eslint-enable ember/no-private-routing-service */

    test('the Nexus public and console routes are mapped and the blocked legacy routes are not', function (assert) {
        ['auth.login', 'console.account.auth', 'console.settings.auth', 'console.settings.notifications'].forEach((name) => {
            assert.true(hasRoute(this.owner, name), `${name} is in router.map.js`);
        });
        ['auth.two-fa', 'auth.forgot-password', 'auth.verification', 'onboard', 'console.admin.virtual', 'console.account.organizations', 'console.settings.two-fa'].forEach((name) => {
            assert.false(hasRoute(this.owner, name), `${name} is not in router.map.js`);
        });
    });

    test('a public page can carry more of its own path', function (assert) {
        // eslint-disable-next-line ember/no-private-routing-service
        const router = this.owner.lookup('router:main');
        router.setupRouter();
        // eslint-disable-next-line ember/no-private-routing-service
        const recognize = (url) => router._routerMicrolib.recognizer.recognize(url);

        const nested = recognize('/~/t/northwind/NOR1000000001US');
        assert.deepEqual(
            nested.slice(-2).map((handler) => handler.handler),
            ['virtual', 'virtual.path'],
            'the virtual route still renders a nested public path'
        );
        assert.strictEqual(nested[nested.length - 2].params.slug, 't');
        assert.strictEqual(nested[nested.length - 1].params.path, 'northwind/NOR1000000001US');

        const bare = recognize('/~/track');
        assert.strictEqual(bare[bare.length - 1].handler, 'virtual.index', 'a single segment is unchanged');
    });
});
