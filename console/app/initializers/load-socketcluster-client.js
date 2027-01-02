import config from '@fleetbase/console/config/environment';

export function initialize() {
    // Check if the script already exists
    // Only insert the script tag if it doesn't already exist
    if (!document.querySelector('script[data-socketcluster-client]')) {
        const socketClusterClientScript = document.createElement('script');
        socketClusterClientScript.setAttribute('data-socketcluster-client', '1');
        // PR-Z: respeita rootURL (build same-origin sob /app/expedicao/console/).
        const rootPrefix = (config.rootURL || '/').replace(/\/+$/, '');
        socketClusterClientScript.src = `${rootPrefix}/assets/socketcluster-client.min.js`;
        document.body.appendChild(socketClusterClientScript);
    }
}

export default {
    initialize,
};
