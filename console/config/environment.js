/* Modificado/adicionado pela Expedição Nexus em 2026-12-30 (ver MODIFICATIONS.md). */
'use strict';
const toBoolean = require('./utils/to-boolean');
const getenv = require('./utils/getenv');
const fixApiHost = require('./utils/fix-api-host');
const asArray = require('./utils/as-array');
const inlinePlaceholder = require('./utils/inline-placeholder');
const { version } = require('../package');

module.exports = function (environment) {
    const ENV = {
        modulePrefix: '@fleetbase/console',
        version,
        environment,
        // Prefixo onde o console é servido (ex.: /app/expedicao/console/). O
        // default '/' preserva staging/CI antigos e o build sem prefixo.
        rootURL: getenv('ROOT_URL', '/'),
        locationType: 'history',
        EmberENV: {
            EXTEND_PROTOTYPES: true,
            FEATURES: {
                // Here you can enable experimental features on an ember canary build
                // e.g. EMBER_NATIVE_DECORATOR_SUPPORT: true
            },
        },

        APP: {
            autoboot: true,
            extensions: asArray(getenv('EXTENSIONS')),
            disableRuntimeConfig: toBoolean(getenv('DISABLE_RUNTIME_CONFIG', environment === 'production')),
            disableFleetbaseAttribution: toBoolean(getenv('DISABLE_FLEETBASE_ATTRIBUTION', true)),
            // P3.0/P3.1: proveniência fixada no build (Docker/CI) e contexto only-same-origin do BFF.
            build: {
                version: getenv('APP_VERSION', version),
                commit: getenv('APP_COMMIT', ''),
                sourceUrl: getenv('APP_SOURCE_URL', 'https://github.com/spiesdan/nexus-expedicao'),
                builtAt: getenv('APP_BUILT_AT', ''),
            },
            nexusContextPath: '/api/v1/expedicao/console/context',
        },

        API: {
            host: fixApiHost(getenv('API_HOST'), toBoolean(getenv('API_SECURE'))),
            namespace: getenv('API_NAMESPACE', 'int/v1'),
        },

        osrm: {
            host: getenv('OSRM_HOST', ''),
            servers: {},
        },

        socket: {
            path: getenv('SOCKETCLUSTER_PATH', '/socketcluster/'),
            hostname: getenv('SOCKETCLUSTER_HOST'),
            secure: toBoolean(getenv('SOCKETCLUSTER_SECURE', false)),
            port: getenv('SOCKETCLUSTER_PORT', 38000),
        },

        stripe: {
            publishableKey: getenv('STRIPE_KEY'),
        },

        defaultValues: {
            categoryImage: inlinePlaceholder('contact'),
            placeholderImage: inlinePlaceholder('contact'),
            placeholderImageOld: inlinePlaceholder('contact'),
            driverImage: getenv('DEFAULT_DRIVER_IMAGE', inlinePlaceholder('driver')),
            userImage: getenv('DEFAULT_USER_IMAGE', inlinePlaceholder('contact')),
            contactImage: getenv('DEFAULT_CONTACT_IMAGE', inlinePlaceholder('contact')),
            customerImage: getenv('DEFAULT_CUSTOMER_IMAGE', inlinePlaceholder('customer')),
            entityImage: inlinePlaceholder('vendor'),
            vendorImage: getenv('DEFAULT_VENDOR_IMAGE', inlinePlaceholder('vendor')),
            vehicleImage: getenv('DEFAULT_VEHICLE_IMAGE', inlinePlaceholder('vehicle')),
            trailerImage: getenv('DEFAULT_TRAILER_IMAGE', inlinePlaceholder('trailer')),
            fleetImage: getenv('DEFAULT_FLEET_IMAGE', inlinePlaceholder('fleet')),
            vehicleAvatar: inlinePlaceholder('vehicle'),
            driverAvatar: inlinePlaceholder('driver'),
            placeAvatar: inlinePlaceholder('contact'),
            extensionIcon: inlinePlaceholder('vendor'),
        },

        'ember-simple-auth': {
            routeAfterAuthentication: 'console',
        },

        'ember-local-storage': {
            namespace: '@fleetbase',
            keyDelimiter: '/',
            includeEmberDataSupport: true,
        },

        'ember-cli-notifications': {
            autoClear: true,
            clearDuration: 1000 * 3.5,
        },
    };

    if (environment === 'development') {
        // ENV.APP.LOG_RESOLVER = true;
        // ENV.APP.LOG_ACTIVE_GENERATION = true;
        // ENV.APP.LOG_TRANSITIONS = true;
        // ENV.APP.LOG_TRANSITIONS_INTERNAL = true;
        // ENV.APP.LOG_VIEW_LOOKUPS = true;
    }

    if (environment === 'test') {
        // Testem prefers this...
        ENV.locationType = 'none';

        // keep test console output quieter
        ENV.APP.LOG_ACTIVE_GENERATION = false;
        ENV.APP.LOG_VIEW_LOOKUPS = false;

        ENV.APP.rootElement = '#ember-testing';
        ENV.APP.autoboot = false;
    }

    if (environment === 'production') {
        // here you can enable a production-specific feature
    }

    return ENV;
};
