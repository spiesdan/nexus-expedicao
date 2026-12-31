import Controller, { inject as controller } from '@ember/controller';
import { tracked } from '@glimmer/tracking';
import { inject as service } from '@ember/service';
import { action } from '@ember/object';

export default class ConsoleAccountOrganizationsController extends Controller {
    @controller('console') console;
    @service currentUser;
    @service intl;
    @service modalsManager;
    @service notifications;
    @service organizations;
    @service router;

    /** The organization open in the sheet (`OrganizationSheet`), or null. */
    @tracked edited = null;

    get rows() {
        return [...(this.model ?? [])].map((organization) => {
            const isCurrent = organization.id === this.currentUser.companyId;
            const isOwner = this.#isOwner(organization);

            return {
                organization,
                isCurrent,
                role: isOwner ? this.intl.t('console.account-organizations.role-owner') : (organization.role ?? this.intl.t('console.account-organizations.role-member')),
                items: this.#menu(organization, { isCurrent, isOwner }),
            };
        });
    }

    #isOwner(organization) {
        return Boolean(organization.ownerId) && organization.ownerId === this.currentUser.id;
    }

    /** What can be done with an organization. Its last member cannot leave it: nobody could open it again. */
    #menu(organization, { isCurrent, isOwner }) {
        const isAlone = isOwner && !(organization.users_count > 1);
        const isOnly = this.model.length < 2;
        const item = (label, action, blocked = null) => {
            const description = isCurrent ? blocked : this.intl.t('console.account-organizations.open-it-first');
            return { label, action, description, disabled: Boolean(description) };
        };
        const onlyMember = this.intl.t('console.account-organizations.only-member');

        return [
            isOwner && item(this.intl.t('console.account-organizations.edit'), () => this.editOrganization(organization)),
            isOwner && item(this.intl.t('console.account-organizations.give'), () => this.giveOrganization(organization), isAlone ? onlyMember : null),
            item(this.intl.t('console.account-organizations.leave'), () => this.leaveOrganization(organization), isOnly ? this.intl.t('console.account-organizations.only-organization') : isAlone ? onlyMember : null),
        ].filter(Boolean);
    }

    @action openOrganization(organization) {
        return this.console.switchOrganization(organization);
    }

    @action addOrganization() {
        this.console.createOrJoinOrg();
    }

    @action async joinOrganization(invitation) {
        try {
            await this.organizations.join(invitation);
        } catch (error) {
            this.notifications.serverError(error);
        }
    }

    @action async declineInvitation(invitation) {
        try {
            await this.organizations.decline(invitation);
            this.notifications.success(this.intl.t('console.account-organizations.invitation-declined', { name: invitation.organization.name }));
        } catch (error) {
            this.notifications.serverError(error);
        }
    }

    /** Leaving opens the next organization; an owner names the new one first. */
    @action leaveOrganization(organization) {
        if (this.#isOwner(organization)) {
            return this.#chooseOwner(organization, { leave: true });
        }

        this.modalsManager.show('modals/leave-organization', {
            title: this.intl.t('console.account-organizations.leave-title', { name: organization.name }),
            modalClass: 'modal-sm',
            organization,
            declineButtonText: this.intl.t('console.account-organizations.stay'),
            acceptButtonText: this.intl.t('console.account-organizations.leave'),
            acceptButtonScheme: 'danger',
            // Open until it worked: a failure leaves it to try again.
            keepOpen: true,
            confirm: async (modal) => {
                modal.startLoading();
                try {
                    await organization.leave();
                } catch (error) {
                    modal.stopLoading();
                    this.notifications.serverError(error);
                    return;
                }
                this.organizations.open(this.#nextName(organization));
            },
        });
    }

    @action giveOrganization(organization) {
        this.#chooseOwner(organization, { leave: false });
    }

    #chooseOwner(organization, { leave }) {
        organization.loadUsers({ exclude: [this.currentUser.id] });

        this.modalsManager.show('modals/leave-organization', {
            title: leave ? this.intl.t('console.account-organizations.choose-owner-title') : this.intl.t('console.account-organizations.give-title', { name: organization.name }),
            modalClass: 'modal-sm',
            organization,
            needsOwner: true,
            leave,
            newOwnerId: null,
            acceptButtonText: leave ? this.intl.t('console.account-organizations.give-and-leave') : this.intl.t('console.account-organizations.give-it'),
            acceptButtonScheme: leave ? 'danger' : 'primary',
            acceptButtonDisabled: true,
            selectNewOwner: (newOwnerId) => {
                const name = [...(organization.users ?? [])].find((user) => user.id === newOwnerId)?.name;
                this.modalsManager.setOption('newOwnerId', newOwnerId);
                this.modalsManager.setOption('acceptButtonDisabled', !newOwnerId);
                if (name) {
                    this.modalsManager.setOption('acceptButtonText', leave ? this.intl.t('console.account-organizations.give-to-and-leave', { name }) : this.intl.t('console.account-organizations.give-to', { name }));
                }
            },
            // Open until it worked: a failure leaves it to try again.
            keepOpen: true,
            confirm: async (modal, done) => {
                modal.startLoading();
                try {
                    await organization.transferOwnership(this.modalsManager.getOption('newOwnerId'), leave ? { leave: true } : {});
                } catch (error) {
                    modal.stopLoading();
                    this.notifications.serverError(error);
                    return;
                }

                if (leave) {
                    return this.organizations.open(this.#nextName(organization));
                }
                done?.();
                this.notifications.success(this.intl.t('console.account-organizations.has-new-owner', { name: organization.name }));
                this.router.refresh();
            },
        });
    }

    /** The one the server opens after leaving, where there is only one it can be. */
    #nextName(left) {
        const others = [...this.model].filter((organization) => organization !== left);
        return others.length === 1 ? others[0].name : null;
    }

    @action editOrganization(organization) {
        this.edited = organization;
    }

    /** Closing the sheet drops unsaved edits. */
    @action closeSheet() {
        if (this.edited && !this.edited.isSaving) {
            this.edited.rollbackAttributes();
        }
        this.edited = null;
    }

    /** @return {Promise<boolean>} whether it saved; the sheet stays open when it did not */
    @action async saveOrganization(organization) {
        try {
            await organization.save();
        } catch (error) {
            this.notifications.serverError(error);
            return false;
        }

        this.edited = null;
        this.router.refresh();
        return true;
    }
}
