import { ComponentRef, Injectable, effect, inject, untracked } from '@angular/core';
import { Router } from '@angular/router';
import type { GameInvitation } from '@chesspecker/api-definitions';

import {
	ConfirmGameAnswer,
	ConfirmGameModalComponent,
} from '@app/component/confirm-game-modal/confirm-game-modal.component';
import type { TranslationRef } from '@app/definition/i18n.type';
import { I18n, i18nRef } from '@app/i18n';
import { Modal } from '@app/model/modal.model';
import { ApiSocketService } from '@app/service/api-socket.service';
import { NotificationService } from '@app/service/notification.service';
import { GameInvitationStore } from '@app/store/game-invitation.store';
import { ModalStore } from '@app/store/modal.store';
import { SessionStore } from '@app/store/session.store';
import { HttpError } from '@app/util/http-error';

const SETTLE_MARGIN_MS = 500;

@Injectable({
	providedIn: 'root',
})
export class LiveInvitationService {
	private readonly store = inject(GameInvitationStore);
	private readonly session = inject(SessionStore);
	private readonly apiSocket = inject(ApiSocketService);
	private readonly modalStore = inject(ModalStore);
	private readonly notificationService = inject(NotificationService);
	private readonly router = inject(Router);

	private asked: string | undefined;
	private modal: ComponentRef<Modal<ConfirmGameAnswer>> | null = null;

	constructor() {
		this.watchConnection();
		this.watchSent();
		this.watchWaiting();
	}

	async stopWaiting(invitation: GameInvitation): Promise<void> {
		this.store.stopWaiting();

		try {
			await this.store.postpone(invitation.uuid);
		} catch (error: unknown) {
			console.error('Could not stop waiting for a game', error);
			await this.settle(invitation);
		}
	}

	private watchConnection(): void {
		effect(() => {
			this.session.isAuthenticated();
			this.apiSocket.isConnected();

			void untracked(() => this.store.refresh());
		});
	}

	private watchSent(): void {
		effect(() => {
			const ready = this.store.sent().find(({ confirmWithinMs }) => null !== confirmWithinMs);

			untracked(() => {
				this.follow(ready);
			});
		});
	}

	private watchWaiting(): void {
		effect((onCleanup) => {
			const waiting = this.store.waiting();

			if (null === waiting) {
				return;
			}

			const current = this.store.received().find(({ uuid }) => uuid === waiting.uuid);
			const remaining = current?.confirmWithinMs ?? null;

			if (null === remaining) {
				void untracked(() => this.settle(waiting));

				return;
			}

			const timeout = setTimeout(() => {
				void this.settle(waiting);
			}, remaining + SETTLE_MARGIN_MS);

			onCleanup(() => {
				clearTimeout(timeout);
			});
		});
	}

	private follow(ready: GameInvitation | undefined): void {
		if (this.asked === ready?.uuid) {
			return;
		}

		this.asked = ready?.uuid;
		this.modal?.instance.close('gone');

		if (undefined !== ready) {
			void this.ask(ready);
		}
	}

	private async ask(invitation: GameInvitation): Promise<void> {
		const answer = await this.openModal(invitation);

		if ('play' === answer) {
			await this.play(invitation);
		} else if ('postpone' === answer) {
			await this.postpone(invitation);
		} else {
			this.release(invitation);
			void this.store.refresh();
		}
	}

	private async openModal(invitation: GameInvitation): Promise<ConfirmGameAnswer> {
		const deadline = Date.now() + (invitation.confirmWithinMs ?? 0);
		const modal = await this.modalStore.open(ConfirmGameModalComponent);

		modal.setInput('invitation', invitation);
		modal.setInput('deadline', deadline);
		this.modal = modal;

		const answer = await new Promise<ConfirmGameAnswer>((resolve) => {
			modal.instance.onClose$.subscribe(resolve);
			modal.onDestroy(() => {
				resolve('postpone');
			});

			if (this.asked !== invitation.uuid) {
				modal.instance.close('gone');
			}
		});

		if (modal === this.modal) {
			this.modal = null;
		}

		return answer;
	}

	private async play(invitation: GameInvitation): Promise<void> {
		try {
			await this.openGame(await this.store.confirm(invitation.uuid));
		} catch (error: unknown) {
			const { username } = invitation.invitee;

			this.report(error, i18nRef(I18n.common.INVITATION_GONE, { username }));
		}
	}

	private async postpone(invitation: GameInvitation): Promise<void> {
		try {
			await this.store.postpone(invitation.uuid);
			this.release(invitation);
		} catch (error: unknown) {
			console.error('Could not put a game off', error);
		}
	}

	private release(invitation: GameInvitation): void {
		if (this.asked === invitation.uuid) {
			this.asked = undefined;
		}
	}

	private async settle(invitation: GameInvitation): Promise<void> {
		const { username } = invitation.inviter;
		const refusal = i18nRef(I18n.common.INVITATION_UNAVAILABLE, { username });

		this.store.stopWaiting();
		void this.store.refresh();

		try {
			const settled = await this.store.find(invitation.uuid);

			if (null === settled.gameUuid) {
				this.notificationService.notify(refusal);
			} else {
				await this.openGame(settled);
			}
		} catch (error: unknown) {
			this.report(error, refusal);
		}
	}

	private async openGame({ gameUuid }: GameInvitation): Promise<void> {
		if (null !== gameUuid) {
			await this.router.navigateByUrl(`/play/game/${gameUuid}`);
		}
	}

	private report(error: unknown, refusal: TranslationRef): void {
		console.error('Could not start a game', error);
		this.notificationService.notify(
			undefined === HttpError.toFailure(error) ? HttpError.toRef(error, refusal) : refusal,
		);
	}
}
