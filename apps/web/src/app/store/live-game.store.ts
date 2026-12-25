import { Injectable, computed, effect, inject, untracked } from '@angular/core';
import type { LiveGame } from '@chesspecker/api-definitions';
import { patchState, signalStore, withState } from '@ngrx/signals';

import { Resettable } from '@app/definition/resettable.interface';
import {
	FriendGameRow,
	OngoingFriendGameRow,
} from '@app/repository/definition/friend-game-schema.interface';
import { FriendGameRepository } from '@app/repository/friend-game.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { ApiSocketService } from '@app/service/api-socket.service';
import { SessionStore } from '@app/store/session.store';
import { SaveFriendGamesUseCase } from '@app/use-case/save-friend-games.use-case';
import { ApiCancelledError } from '@app/util/api-cancelled-error';
import { hasClock } from '@app/util/has-clock';

export type ShownLiveGame = LiveGame | OngoingFriendGameRow;

interface LiveGameStoreProps {
	games: readonly LiveGame[];
	copies: readonly OngoingFriendGameRow[];
	savedCount: number;
	isLoaded: boolean;
	isAnswered: boolean;
}

const initialState: LiveGameStoreProps = {
	games: [],
	copies: [],
	savedCount: 0,
	isLoaded: false,
	isAnswered: false,
};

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
	private readonly repository = inject(FriendGameRepository);
	private readonly saveFriendGamesUseCase = inject(SaveFriendGamesUseCase);

	private latestRead = 0;
	private isReading = false;

	readonly shown = computed<readonly ShownLiveGame[]>(() =>
		this.isAnswered() ? this.games() : this.copies(),
	);

	readonly isEmpty = computed(() => 0 === this.shown().length);
	readonly isOutdated = computed(
		() =>
			!this.isAnswered() &&
			(this.isLoaded() || !['unknown', 'authenticated'].includes(this.session.status())),
	);

	readonly clockGame = computed(() =>
		this.games().find(({ timeControl }) => hasClock(timeControl)),
	);

	readonly isPlayingClock = computed(() => undefined !== this.clockGame());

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

		this.loadCopies();
	}

	async refresh(): Promise<void> {
		if (!this.session.isAuthenticated()) {
			return;
		}

		const read = ++this.latestRead;

		this.isReading = true;

		try {
			const games = await this.apiSdk.GET.liveGame('', { cancellable: false });

			const isLatest = read === this.latestRead;

			if (isLatest) {
				patchState(this, { games: games.filter(isPlaying), isAnswered: true });
			}

			void this.keep(isLatest ? games : games.filter((game) => !isPlaying(game)));
		} catch (error: unknown) {
			if (!ApiCancelledError.is(error)) {
				console.error('Could not load the games being played', error);
			}
		} finally {
			if (read === this.latestRead) {
				this.isReading = false;
				patchState(this, { isLoaded: true });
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

			return { games: isPlaying(game) ? [game, ...others] : others };
		});

		void this.keep([game]);

		if (this.isReading) {
			void this.refresh();
		}
	}

	private async keep(games: readonly LiveGame[]): Promise<void> {
		if (0 === games.length) {
			return;
		}

		try {
			await this.saveFriendGamesUseCase.execute(games);

			if (!games.every(isPlaying)) {
				patchState(this, ({ savedCount }) => ({ savedCount: savedCount + 1 }));
			}
		} catch (error: unknown) {
			console.error('Could not keep the games with friends on the device', error);
		}
	}

	private loadCopies(): void {
		void this.repository
			.list('friendGame')
			.catch((): FriendGameRow[] => [])
			.then((rows) => {
				const copies = rows
					.filter((row) => 'playing' === row.status)
					.toSorted((first, second) => second.updatedAt.getTime() - first.updatedAt.getTime());

				patchState(this, { copies });
			});
	}
}

function isPlaying({ status }: LiveGame): boolean {
	return 'playing' === status;
}
