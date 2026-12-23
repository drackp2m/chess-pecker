import { Injectable, computed, effect, inject, untracked } from '@angular/core';
import { parseTimeControl } from '@chesspecker/api-definitions';
import type { LiveGame } from '@chesspecker/api-definitions';
import { patchState, signalStore, withState } from '@ngrx/signals';

import { Resettable } from '@app/definition/resettable.interface';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { ApiSocketService } from '@app/service/api-socket.service';
import { SessionStore } from '@app/store/session.store';
import { ApiCancelledError } from '@app/util/api-cancelled-error';

interface LiveGameStoreProps {
	games: readonly LiveGame[];
}

const initialState: LiveGameStoreProps = {
	games: [],
};

export function hasClock(timeControl: string): boolean {
	return 'clock' === parseTimeControl(timeControl)?.kind;
}

@Injectable({
	providedIn: 'root',
})
export class LiveGameStore
	extends signalStore({ protectedState: false }, withState(initialState))
	implements Resettable
{
	private readonly apiSdk = inject(ApiSdkService);
	private readonly apiSocket = inject(ApiSocketService);
	private readonly session = inject(SessionStore);

	private latestRead = 0;
	private isReading = false;

	readonly isEmpty = computed(() => 0 === this.games().length);
	readonly isPlayingClock = computed(() =>
		this.games().some(({ timeControl }) => hasClock(timeControl)),
	);

	constructor() {
		super();

		this.apiSocket.on('live-game:changed', (game) => {
			this.receive(game);
		});
		this.apiSocket.on('game-invitation:changed', () => {
			void this.refresh();
		});

		effect(() => {
			this.session.isAuthenticated();
			this.apiSocket.isConnected();

			void untracked(() => this.refresh());
		});
	}

	async refresh(): Promise<void> {
		if (!this.session.isAuthenticated()) {
			return;
		}

		const read = ++this.latestRead;

		this.isReading = true;

		try {
			const games = await this.apiSdk.GET.liveGame('', { cancellable: false });

			if (read === this.latestRead) {
				patchState(this, { games });
			}
		} catch (error: unknown) {
			if (!ApiCancelledError.is(error)) {
				console.error('Could not load the games being played', error);
			}
		} finally {
			if (read === this.latestRead) {
				this.isReading = false;
			}
		}
	}

	reset(): void {
		this.latestRead++;
		this.isReading = false;
		patchState(this, initialState);
	}

	private receive(game: LiveGame): void {
		patchState(this, ({ games }) => {
			const others = games.filter(({ uuid }) => uuid !== game.uuid);

			return { games: 'playing' === game.status ? [game, ...others] : others };
		});

		if (this.isReading) {
			void this.refresh();
		}
	}
}
