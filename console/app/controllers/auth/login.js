import Controller from '@ember/controller';
import { inject as service } from '@ember/service';
import { tracked } from '@glimmer/tracking';
import { action } from '@ember/object';
import pathToRoute from '@fleetbase/ember-core/utils/path-to-route';
import errorText from '../../utils/error-text';

/** More providers than this sit in a row, each a logo over its name. */
const PROVIDER_ROWS = 2;

export default class AuthLoginController extends Controller {
    @service notifications;
    @service urlSearchParams;
    @service session;
    @service router;
    @service intl;
    @service fetch;
    @service oauth;

    /**
     * Whether or not to remember the users session
     *
     * @var {Boolean}
     */
    @tracked rememberMe = false;

    /**
     * Whether the password field shows its text (B5's Show / Hide toggle).
     *
     * @var {Boolean}
     */
    @tracked showPassword = false;

    /**
     * The identity to authenticate with
     *
     * @var {String}
     */
    @tracked identity = null;

    /**
     * The password to authenticate with
     *
     * @var {String}
     */
    @tracked password = null;

    /**
     * Login is validating user input
     *
     * @var {Boolean}
     */
    @tracked isValidating = false;

    /**
     * Login is processing
     *
     * @var {Boolean}
     */
    @tracked isLoading = false;

    /**
     * If the connection or requesst it taking too long
     *
     * @var {Boolean}
     */
    @tracked isSlowConnection = false;

    /**
     * Interval to determine when to timeout the request
     *
     * @var {Integer}
     */
    @tracked timeout = null;

    /**
     * Number of failed login attempts
     *
     * @var {Integer}
     */
    @tracked failedAttempts = 0;

    /**
     * Authentication token.
     *
     * @memberof AuthLoginController
     */
    @tracked token;

    /** What the card asks for: `email`, then `password`, or `ways` (another way to sign in). */
    @tracked stage = 'email';

    /** Why the last try did not work, under the password. */
    @tracked error = null;

    get showsProviderTiles() {
        return this.oauth.providers.length > PROVIDER_ROWS;
    }

    get identityInitial() {
        return (this.identity ?? '').charAt(0);
    }

    @action continueToPassword(event) {
        event?.preventDefault?.();
        if (!this.identity?.trim()) {
            return this.notifications.warning(this.intl.t('auth.login.no-identity-notification'));
        }

        this.error = null;
        this.stage = 'password';
    }

    @action changeIdentity() {
        this.reset('error');
        this.error = null;
        this.stage = 'email';
    }

    @action focus(element) {
        element.focus();
    }

    @action toggleShowPassword() {
        this.showPassword = !this.showPassword;
    }

    /**
     * Action to login user.
     *
     * @param {Event} event
     * @return {void}
     * @memberof AuthLoginController
     */
    @action async login(event) {
        // firefox patch
        event.preventDefault();
        // get user credentials
        const { identity, password, rememberMe } = this;

        // If no password error
        if (!identity) {
            return this.notifications.warning(this.intl.t('auth.login.no-identity-notification'));
        }

        // If no password error
        if (!password) {
            return this.notifications.warning(this.intl.t('auth.login.no-identity-notification'));
        }

        this.error = null;
        // start loader
        this.set('isLoading', true);
        // set where to redirect on login
        this.setRedirect();

        // Submit the password first. The server only starts a two-factor session once the
        // password checks out, so the emailed/SMS code can never stand in for it.
        let response;
        try {
            response = await this.fetch.post('auth/login', { identity, password, remember: rememberMe });
        } catch (error) {
            return this.handleLoginError(error);
        }

        // P3.2 (segurança): o console Nexus não expõe a rota `auth.two-fa`; sem a
        // etapa de código não há como concluir o login, então avisa e fica no formulário.
        if (response?.isEnabled === true && response.twoFaSession) {
            this.notifications.warning(this.intl.t('auth.login.two-fa-unavailable'));
            return this.reset('error');
        }

        // Establish the session with the token just issued, rather than sending the
        // password a second time.
        try {
            await this.session.authenticate('authenticator:fleetbase', { identity, authToken: response?.token }, rememberMe);
        } catch (error) {
            return this.handleLoginError(error);
        }

        if (this.session.isAuthenticated) {
            this.success();
        }
    }

    /**
     * Route a failed login to the right follow-up.
     *
     * @param {Error} error
     * @return {void}
     */
    handleLoginError(error) {
        this.failedAttempts++;

        // Handle unverified user (P3.2: a rota de verificação saiu do router; só mostra o aviso)
        if (error.toString().includes('not verified')) {
            this.error = this.intl.t('auth.login.unverified-notification');
            return this.reset('error');
        }

        // Handle password reset required (P3.2: a rota de redefinição saiu do router; só mostra o aviso)
        if (error.toString().includes('reset required')) {
            this.error = this.intl.t('auth.login.password-reset-required');
            return this.reset('error');
        }

        return this.failure(error);
    }

    /**
     * Begin an OAuth sign-in.
     *
     * Deliberately does not reuse login(): there is no typed identity or password
     * here — the provider has not told us who this is yet. Two-factor is still
     * enforced, by the server, when the handshake comes back.
     *
     * @param {Object} provider
     * @return {void}
     */
    @action continueWithProvider(provider) {
        if (this.isLoading || !provider?.id) {
            return;
        }

        this.set('isLoading', true);

        // The server validates this path and echoes it back through the callback; it
        // never reaches the redirect host.
        const shift = this.urlSearchParams.get('shift');

        this.oauth.startAuthorization(provider.id, {
            intent: 'login',
            returnTo: shift && shift.startsWith('/') ? shift : null,
        });
    }

    /**
     * Sets correct route to send user to after login.
     *
     * @void
     */
    setRedirect() {
        const shift = this.urlSearchParams.get('shift');

        if (shift) {
            this.session.setRedirect(pathToRoute(shift));
        }
    }

    /**
     * Handles the authentication success
     *
     * @void
     */
    success() {
        this.reset('success');
    }

    /**
     * Handles the authentication failure
     *
     * @param {String} error An error message
     * @void
     */
    failure(error) {
        this.error = errorText(error, this.intl.t('auth.login.oauth.errors.generic'));
        this.reset('error');
    }

    /**
     * Handles the request slow connection
     *
     * @void
     */
    slowConnection() {
        this.notifications.error(this.intl.t('auth.login.slow-connection-message'));
    }

    /**
     * Reset the login form
     *
     * @param {String} type
     * @void
     */
    reset(type) {
        // reset login form state
        this.isLoading = false;
        this.isSlowConnection = false;
        // reset login form state depending on type of reset
        switch (type) {
            case 'success':
                this.identity = null;
                this.password = null;
                this.stage = 'email';
                this.failedAttempts = 0;
                this.isValidating = false;
                break;
            case 'error':
            case 'fail':
                this.password = null;
                break;
        }
        // clearTimeout(this.timeout);
    }
}
