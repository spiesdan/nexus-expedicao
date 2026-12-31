/* Modificado/adicionado pela Expedição Nexus em 2026-12-30 (ver MODIFICATIONS.md). */
/**
 * Warms the same-origin BFF console context while the Ember scripts download.
 * P3.0/P3.1: no localStorage/session token, no Authorization/Bearer header and
 * no direct zone/registry/branding/auth calls. `fetch` carries the HttpOnly
 * `nexus_session` cookie with `credentials: 'same-origin'`.
 *
 * Answers are kept in `window.fleetbaseEarly` by exact URL, the key
 * ember-core's `utils/early-response` looks up.
 */
(function (w, d) {
    try {
        var env = w.fleetbaseBootConfig || {};
        var early = (w.fleetbaseEarly = {});
        var namespace = String(env.namespace || 'api/v1/expedicao/console').replace(/^\/+|\/+$/g, '');
        var origin = String(env.host || '').replace(/\/+$/, '');
        var contextUrl = (origin || w.location.origin) + '/' + namespace + '/context';
        var ask = function (url) {
            var response = w.fetch(url, {
                credentials: 'same-origin',
                headers: { Accept: 'application/json' },
            });
            early[url] = { response: response, at: Date.now() };
            response.catch(function () {});
            return response;
        };

        ask(contextUrl);

        if (!env.disableRuntimeConfig) {
            ask('/fleetbase.config.json');
        }
    } catch (e) {
        w.fleetbaseEarly = w.fleetbaseEarly || {};
    }
})(window, document);
