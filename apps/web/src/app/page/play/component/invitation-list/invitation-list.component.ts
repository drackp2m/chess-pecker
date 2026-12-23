import { NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import type { GameInvitation } from '@chesspecker/api-definitions';
import { ChessFen, PieceColor } from '@chesspecker/chess';

import { AvatarComponent } from '@app/component/avatar/avatar.component';
import type { TranslationRef } from '@app/definition/i18n.type';
import { ButtonDirective } from '@app/directive/button.directive';
import { I18n, i18nRef } from '@app/i18n';
import { TimeControlComponent } from '@app/page/play/component/time-control/time-control.component';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { LiveInvitationService } from '@app/service/live-invitation.service';
import { NotificationService } from '@app/service/notification.service';
import { GameInvitationStore } from '@app/store/game-invitation.store';
import { API_FAILURE, HttpError } from '@app/util/http-error';

const USUAL_START = ChessFen.serialize(ChessFen.initial());

@Component({
	selector: 'app-invitation-list',
	templateUrl: './invitation-list.component.html',
	styleUrl: './invitation-list.component.scss',
	imports: [AvatarComponent, ButtonDirective, NgTemplateOutlet, TimeControlComponent, I18nPipe],
})
export class InvitationListComponent implements OnInit {
	protected readonly I18n = I18n;

	readonly store = inject(GameInvitationStore);

	private readonly liveInvitation = inject(LiveInvitationService);
	private readonly notificationService = inject(NotificationService);
	private readonly router = inject(Router);

	ngOnInit(): void {
		void this.store.refresh();
	}

	sideOf(invitation: GameInvitation, isReceived: boolean): TranslationRef {
		const { inviterColor } = invitation;
		const side = isReceived ? oppositeOf(inviterColor) : inviterColor;

		return { key: I18n.match.INVITATION_SIDE, params: { side: side ?? 'random' } };
	}

	hasOwnStart(invitation: GameInvitation): boolean {
		return USUAL_START !== invitation.startFen;
	}

	isWaiting(invitation: GameInvitation): boolean {
		return invitation.uuid === this.store.waiting()?.uuid;
	}

	async accept({ uuid, inviter: { username } }: GameInvitation): Promise<void> {
		try {
			const { gameUuid } = await this.store.accept(uuid);

			if (null !== gameUuid) {
				await this.router.navigateByUrl(`/play/game/${gameUuid}`);
			}
		} catch (error: unknown) {
			this.report(
				error,
				API_FAILURE.inviterOffline === HttpError.toFailure(error)
					? i18nRef(I18n.match.INVITATION_OFFLINE, { username })
					: i18nRef(I18n.match.INVITATION_ANSWER_ERROR),
			);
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

function oppositeOf(color: PieceColor | null): PieceColor | null {
	if (null === color) {
		return null;
	}

	return 'white' === color ? 'black' : 'white';
}
