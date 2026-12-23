import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { timeControlLabel } from '@chesspecker/api-definitions';
import type { GameInvitation } from '@chesspecker/api-definitions';

import { ButtonDirective } from '@app/directive/button.directive';
import { I18n } from '@app/i18n';
import { Modal } from '@app/model/modal.model';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { I18nService } from '@app/service/i18n.service';

export type ConfirmGameAnswer = 'play' | 'postpone' | 'gone';

const TICK_MS = 250;

@Component({
	selector: 'app-confirm-game-modal',
	templateUrl: './confirm-game-modal.component.html',
	imports: [ButtonDirective, I18nPipe],
})
export class ConfirmGameModalComponent extends Modal<ConfirmGameAnswer> {
	protected readonly I18n = I18n;

	private readonly i18n = inject(I18nService);

	readonly TITLE = this.i18n.translate(I18n.common.INVITATION_CONFIRM_TITLE);

	readonly invitation = input<GameInvitation | null>(null);
	readonly deadline = input(Number.POSITIVE_INFINITY);

	private readonly now = signal(Date.now());

	readonly terms = computed(() => {
		const invitation = this.invitation();

		return null === invitation
			? undefined
			: {
					username: invitation.invitee.username,
					timeControl: timeControlLabel(invitation.timeControl) ?? invitation.timeControl,
				};
	});

	readonly seconds = computed(() =>
		String(Math.max(0, Math.ceil((this.deadline() - this.now()) / 1000))),
	);

	constructor() {
		super();

		const ticker = setInterval(() => {
			this.tick();
		}, TICK_MS);

		inject(DestroyRef).onDestroy(() => {
			clearInterval(ticker);
		});
	}

	private tick(): void {
		this.now.set(Date.now());

		if (this.deadline() <= this.now()) {
			this.close('gone');
		}
	}
}
