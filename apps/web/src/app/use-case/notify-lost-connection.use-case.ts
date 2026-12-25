import { Injectable, effect, inject, untracked } from '@angular/core';
import { Router } from '@angular/router';

import { I18n, i18nRef } from '@app/i18n';
import { NotificationService } from '@app/service/notification.service';
import { QuietGameService } from '@app/service/quiet-game.service';
import { ConnectionStore } from '@app/store/connection.store';
import { LiveGameStore } from '@app/store/live-game.store';
import { GameUrl } from '@app/util/game-url';

@Injectable({
	providedIn: 'root',
})
export class NotifyLostConnectionUseCase {
	private readonly connectionStore = inject(ConnectionStore);
	private readonly quietGame = inject(QuietGameService);
	private readonly notificationService = inject(NotificationService);
	private readonly liveGameStore = inject(LiveGameStore);
	private readonly router = inject(Router);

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
		if (this.quietGame.isQuiet() || this.isPlayingClock()) {
			return;
		}

		this.notificationService.notify(i18nRef(I18n.common.NO_CONNECTION_DETAIL), {
			isMutable: true,
		});
	}

	private isPlayingClock(): boolean {
		const game = this.liveGameStore.clockGame();

		return undefined !== game && GameUrl.isOpen(this.router.url, game.uuid);
	}
}
