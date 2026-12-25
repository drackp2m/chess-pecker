import { Injectable, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import type { LiveGame } from '@chesspecker/api-definitions';

import { ApiSocketService } from '@app/service/api-socket.service';
import { LiveGameStore } from '@app/store/live-game.store';
import { SessionStore } from '@app/store/session.store';
import { GameUrl } from '@app/util/game-url';
import { hasClock } from '@app/util/has-clock';
import { colorIn, isTurnOf } from '@app/util/live-game-turn';

export type LiveGameAlert = 'clock' | 'turn';

@Injectable({
	providedIn: 'root',
})
export class LiveGameAlertService {
	private readonly store = inject(LiveGameStore);
	private readonly session = inject(SessionStore);
	private readonly apiSocket = inject(ApiSocketService);
	private readonly router = inject(Router);

	private readonly url = computed(() => {
		this.router.lastSuccessfulNavigation();

		return this.router.url;
	});

	readonly alert = computed<LiveGameAlert | undefined>(() => {
		const userUuid = this.session.user()?.uuid;
		const unattended = this.store.games().filter((game) => !this.isInFront(game, userUuid));

		if (unattended.some(({ timeControl }) => hasClock(timeControl))) {
			return 'clock';
		}

		return unattended.some((game) => isTurnOf(game, userUuid)) ? 'turn' : undefined;
	});

	private isInFront(game: LiveGame, userUuid: string | undefined): boolean {
		if (GameUrl.isOpen(this.url(), game.uuid)) {
			return true;
		}

		return this.apiSocket.isConnected() && 'here' === game.presence[colorIn(game, userUuid)].state;
	}
}
