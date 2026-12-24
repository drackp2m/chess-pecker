import { Injectable, effect, inject, untracked } from '@angular/core';

import { I18n, i18nRef } from '@app/i18n';
import { NotificationService } from '@app/service/notification.service';
import { QuietGameService } from '@app/service/quiet-game.service';
import { ConnectionStore } from '@app/store/connection.store';

@Injectable({
	providedIn: 'root',
})
export class NotifyLostConnectionUseCase {
	private readonly connectionStore = inject(ConnectionStore);
	private readonly quietGame = inject(QuietGameService);
	private readonly notificationService = inject(NotificationService);

	constructor() {
		effect(() => {
			if (0 === this.connectionStore.lostCount()) {
				return;
			}

			untracked(() => {
				this.execute();
			});
		});
	}

	execute(): void {
		if (this.quietGame.isQuiet()) {
			return;
		}

		this.notificationService.notify(i18nRef(I18n.common.NO_CONNECTION_DETAIL), {
			isMutable: true,
		});
	}
}
