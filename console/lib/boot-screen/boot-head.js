/* Modificado/adicionado pela Expedição Nexus em 2026-12-30 (ver MODIFICATIONS.md). */
/**
 * Runs before the style files. Sets the boot theme from the server-rendered
 * `<html data-theme>` (or the default) and preloads the locale file, without
 * touching localStorage, session tokens, or document.write.
 *
 * P3.1: the BFF renders theme/brand/locale in the HTML shell; there is no token
 * in storage, no Authorization header and no inline script (CSP script-src 'self').
 */
(function (w, d) {
    var boot = (w.fleetbaseBoot = { theme: 'dark', user: null, saved: null });
    try {
        var root = d.documentElement;
        var theme = root.getAttribute('data-theme');
        boot.theme = theme === 'light' ? 'light' : 'dark';
        root.setAttribute('data-boot-theme', boot.theme);
        if (!root.getAttribute('lang')) {
            root.lang = 'pt-BR';
        }

        // Non-sensitive UI skeleton only (allowed by the security position); never session/token.
        try {
            var saved = JSON.parse(w.localStorage.getItem('fleetbase:boot-desk') || 'null');
            boot.saved = saved && saved.v === 1 ? saved : null;
        } catch (e) {
            boot.saved = null;
        }

        var files = d.querySelector('meta[name="fleetbase:locales"]');
        if (files) {
            var locale = (root.getAttribute('lang') || 'pt-br').toLowerCase().replace(/_/g, '-');
            var file = JSON.parse(files.content)[locale];
            if (file) {
                var link = d.createElement('link');
                link.rel = 'preload';
                link.as = 'script';
                link.href = file;
                d.head.appendChild(link);
            }
        }
    } catch (e) {
        boot.error = e;
    }
})(window, document);
