/* eslint-env node */
'use strict';

const fs = require('fs');
const path = require('path');
const Funnel = require('broccoli-funnel');

/**
 * P3.2 (segurança) — as rotas `console.admin*` saíram do router (o BFF é a autoridade).
 * Os componentes de System admin não são mais um chunk próprio nem têm endereço no
 * index.html (`<meta name="fleetbase:admin">` e `assets/@fleetbase/console-admin-*.js`
 * deixam de existir); na produção eles ficam fora do bundle do console. Em dev/testes
 * continuam disponíveis como antes. Componentes que extensões adicionam sob esse nome
 * não são afetados (o filtro só exclui `app/components/admin` do console).
 */
const COMPONENTS = path.join(__dirname, '..', '..', 'app', 'components', 'admin');

/** The compiled names of the components: a template beside a script is compiled into it. */
function componentModules(directory = COMPONENTS, prefix = '') {
    const modules = fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        if (entry.isDirectory()) {
            return componentModules(path.join(directory, entry.name), `${prefix}${entry.name}/`);
        }
        return /\.(js|hbs)$/.test(entry.name) ? [`${prefix}${entry.name.replace(/\.(js|hbs)$/, '.js')}`] : [];
    });

    return [...new Set(modules)];
}

/**
 * Call after `new EmberApp(…)`. Returns what turns the tree of `app.toTree()` into the
 * production build without the console's System admin component modules.
 *
 * @param {Object} app the EmberApp
 * @return {Function} `(tree) => tree`
 */
module.exports = function adminFile(app) {
    // Tests import the components, and a development build is not downloaded far.
    if (app.env !== 'production') {
        return (tree) => tree;
    }

    const packager = app._defaultPackager;
    const packageApplicationJs = packager?.packageApplicationJs;
    if (typeof packageApplicationJs !== 'function') {
        throw new Error('[admin-file] ember-cli packages the application script in another way than this expects.');
    }

    const modules = componentModules().map((name) => `${app.name}/components/admin/${name}`);

    packager.packageApplicationJs = function (tree) {
        return packageApplicationJs.call(this, new Funnel(tree, { exclude: modules }));
    };

    return (tree) => tree;
};
