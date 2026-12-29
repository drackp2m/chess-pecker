import { Component, OnInit, computed, inject, input } from '@angular/core';

import { NoticeComponent } from '@app/component/notice/notice.component';
import { ButtonDirective } from '@app/directive/button.directive';
import { I18n, i18nRef } from '@app/i18n';
import { InvitationAnswerService } from '@app/page/play/service/invitation-answer.service';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { NotificationService } from '@app/service/notification.service';
import { GameInvitationStore } from '@app/store/game-invitation.store';
import { API_FAILURE, HttpError } from '@app/util/http-error';

@Component({
	selector: 'app-rematch',
	templateUrl: './rematch.component.html',
	styleUrl: './rematch.component.scss',
	imports: [NoticeComponent, ButtonDirective, I18nPipe],
})
export class RematchComponent implements OnInit {
	protected readonly I18n = I18n;

	readonly gameUuid = input.required<string>();
	readonly username = input.required<string>();

	readonly store = inject(GameInvitationStore);
	readonly answers = inject(InvitationAnswerService);

	private readonly notificationService = inject(NotificationService);

	readonly received = computed(() =>
		this.store.received().find(({ rematchOfUuid }) => this.gameUuid() === rematchOfUuid),
	);

	readonly sent = computed(() =>
		this.store.sent().find(({ rematchOfUuid }) => this.gameUuid() === rematchOfUuid),
	);

	ngOnInit(): void {
		void this.store.refresh();
	}

	async ask(): Promise<void> {
		try {
			await this.store.askRematch(this.gameUuid());
		} catch (error: unknown) {
			if (API_FAILURE.pendingRematch !== HttpError.toFailure(error)) {
				this.notificationService.notify(
					HttpError.toRef(error, i18nRef(I18n.match.INVITATION_ERROR)),
				);
			}
		}
	}
}
