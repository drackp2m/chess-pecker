import { Injectable, effect, inject, untracked } from '@angular/core';

import { SyncDiscard } from '@app/definition/sync-discard.type';
import { I18n, i18nRef } from '@app/i18n';
import { LanguageService } from '@app/service/language.service';
import { NotificationService } from '@app/service/notification.service';
import { SyncClashStore } from '@app/store/sync-clash.store';

@Injectable({
	providedIn: 'root',
})
export class NotifySyncClashUseCase {
	private readonly clashes = inject(SyncClashStore);
	private readonly notificationService = inject(NotificationService);
	private readonly language = inject(LanguageService);

	constructor() {
		effect(() => {
			const notice = this.clashes.last();

			if (null === notice || notice.isOnScreen) {
				return;
			}

			untracked(() => {
				this.execute(notice);
			});
		});
	}

	execute(discard: SyncDiscard): void {
		const date = new Intl.DateTimeFormat(this.language.selectedLanguage(), {
			dateStyle: 'medium',
		}).format(discard.startedAt);

		const key =
			'gameUuid' in discard
				? I18n.common.GAME_SYNC_CLASH_DISCARDED
				: I18n.common.SYNC_CLASH_DISCARDED;

		this.notificationService.notify(i18nRef(key, { date }), { timeout: null });
	}
}
