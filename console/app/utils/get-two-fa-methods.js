/* Modificado/adicionado pela Expedição Nexus em 2026-12-31 (P3.2, ver MODIFICATIONS.md). */
/**
 * The 2FA methods a user can pick.
 *
 * The authenticator app is only offered where a user sets up their own 2FA: it needs a
 * per-user setup, so it cannot be an organization or system default.
 *
 * @param {Object} [options]
 * @param {boolean} [options.includeAuthenticatorApp=false]
 * @return {Array}
 */
export default function getTwoFaMethods({ includeAuthenticatorApp = false } = {}) {
    const methods = [
        { key: 'sms', name: 'SMS', description: 'Receber um código único por SMS' },
        { key: 'email', name: 'E-mail', description: 'Receber um código único por e-mail' },
    ];

    if (includeAuthenticatorApp) {
        methods.unshift({
            key: 'authenticator_app',
            name: 'Aplicativo autenticador',
            description: 'Gerar códigos em um aplicativo como Authy, 1Password, Microsoft Authenticator ou Google Authenticator',
            recommended: true,
        });
    }

    return methods;
}
