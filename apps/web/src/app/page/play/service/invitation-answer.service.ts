import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import type { GameInvitation } from '@chesspecker/api-definitions';

import type { TranslationRef } from '@app/definition/i18n.type';
import { I18n, i18nRef } from '@app/i18n';
import { LiveInvitationService } from '@app/service/live-invitation.service';
import { NotificationService } from '@app/service/notification.service';
import { GameInvitationStore } from '@app/store/game-invitation.store';
import { LiveGameStore } from '@app/store/live-game.store';
import { hasClock } from '@app/util/has-clock';
import { API_FAILURE, HttpError } from '@app/util/http-error';

@Injectable({
	providedIn: 'root',
})
export class InvitationAnswerService {
	private readonly store = inject(GameInvitationStore);
	private readonly liveGames = inject(LiveGameStore);
	private readonly liveInvitation = inject(LiveInvitationService);
	private readonly notificationService = inject(NotificationService);
	private readonly router = inject(Router);

	isWaiting(invitation: GameInvitation): boolean {
		return invitation.uuid === this.store.waiting()?.uuid;
	}

	isBusyFor(invitation: GameInvitation): boolean {
		return this.liveGames.isPlayingClock() && hasClock(invitation.timeControl);
	}

	canAccept(invitation: GameInvitation): boolean {
		return (
			!this.store.isSubmitting() && null === this.store.waiting() && !this.isBusyFor(invitation)
		);
	}

	async accept({ uuid, inviter: { username } }: GameInvitation): Promise<void> {
		try {
			const { gameUuid } = await this.store.accept(uuid);

			if (null !== gameUuid) {
				await this.router.navigateByUrl(`/play/game/${gameUuid}`);
			}
		} catch (error: unknown) {
			this.report(error, refusalOf(error, username));
		}
	}

	async stopWaiting(invitation: GameInvitation): Promise<void> {
		await this.liveInvitation.stopWaiting(invitation);
	}

	async decline(uuid: string): Promise<void> {
		try {
			await this.store.decline(uuid);
		} catch (error: unknown) {
			this.report(error, i18nRef(I18n.match.INVITATION_ANSWER_ERROR));
		}
	}

	async cancel(uuid: string): Promise<void> {
		try {
			await this.store.cancel(uuid);
		} catch (error: unknown) {
			this.report(error, i18nRef(I18n.match.INVITATION_CANCEL_ERROR));
		}
	}

	private report(error: unknown, message: TranslationRef): void {
		console.error('Could not answer or cancel a game invitation', error);
		this.notificationService.notify(message);
	}
}

function refusalOf(error: unknown, username: string): TranslationRef {
	switch (HttpError.toFailure(error)) {
		case API_FAILURE.inviterOffline:
			return i18nRef(I18n.match.INVITATION_OFFLINE, { username });
		case API_FAILURE.inviterPlaying:
			return i18nRef(I18n.match.INVITATION_RIVAL_BUSY, { username });
		case API_FAILURE.inviteePlaying:
			return i18nRef(I18n.match.INVITATION_BUSY);
		default:
			return i18nRef(I18n.match.INVITATION_ANSWER_ERROR);
	}
}
