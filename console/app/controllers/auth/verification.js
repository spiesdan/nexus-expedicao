import Controller from '@ember/controller';
import { inject as service } from '@ember/service';
import { tracked } from '@glimmer/tracking';
import { action } from '@ember/object';
import { task } from 'ember-concurrency';
import errorText from '../../utils/error-text';

export default class AuthVerificationController extends Controller {
    @service fetch;
    @service notifications;
    @service modalsManager;
    @service currentUser;
    @service router;
    @service session;
    @service intl;

    /** props */
    @tracked hello;
    @tracked token;
    @tracked code;
    @tracked email;
    /** Why the code was refused, under its boxes. */
    @tracked error = null;
    @tracked queryParams = ['hello', 'token', 'code'];

    @action setCode(code) {
        this.code = code;
        if (code) {
            this.error = null;
        }
    }

    @task *verifyCode() {
        this.error = null;
        try {
            const { status, token } = yield this.fetch.post('auth/verify-email', { token: this.token, code: this.code, email: this.email, authenticate: true });
            if (status === 'ok') {
                this.notifications.success(this.intl.t('auth.verification.email-verified'));

                if (token) {
                    this.notifications.info(this.intl.t('auth.verification.welcome', { name: this.intl.t('app.name') }));
                    this.session.manuallyAuthenticate(token);

                    return this.router.transitionTo('console');
                }

                return this.router.transitionTo('auth.login');
            }
        } catch (error) {
            this.error = errorText(error, this.intl.t('auth.login.oauth.errors.generic'));
        }
    }

    @action resendBySms() {
        this.modalsManager.show('modals/verify-by-sms', {
            title: this.intl.t('auth.verification.verify-phone-title'),
            acceptButtonText: this.intl.t('auth.verification.send'),
            phone: this.currentUser.phone,
            confirm: async (modal) => {
                modal.startLoading();
                const phone = modal.getOption('phone');
                if (!phone) {
                    this.notifications.error(this.intl.t('auth.verification.no-phone'));
                    return modal.stopLoading();
                }

                try {
                    await this.fetch.post('onboard/send-verification-sms', { phone, session: this.hello });
                    this.notifications.success(this.intl.t('auth.verification.sms-sent'));
                    modal.done();
                } catch (error) {
                    this.notifications.serverError(error);
                    modal.stopLoading();
                }
            },
        });
    }

    @action resendEmail() {
        this.modalsManager.show('modals/resend-verification-email', {
            title: this.intl.t('auth.verification.resend-code-title'),
            acceptButtonText: this.intl.t('auth.verification.send'),
            email: this.email ?? this.currentUser.email,
            confirm: async (modal) => {
                modal.startLoading();
                const email = modal.getOption('email');
                if (!email) {
                    this.notifications.error(this.intl.t('auth.verification.no-email'));
                    return modal.stopLoading();
                }

                try {
                    await this.fetch.post('onboard/send-verification-email', { email, session: this.hello });
                    this.notifications.success(this.intl.t('auth.verification.email-sent'));
                    modal.done();
                } catch (error) {
                    this.notifications.serverError(error);
                    modal.stopLoading();
                }
            },
        });
    }
}
