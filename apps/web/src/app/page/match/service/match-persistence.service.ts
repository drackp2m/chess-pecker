import { DestroyRef, Injectable, Injector, effect, inject, signal } from '@angular/core';

import { MatchSnapshot } from '@app/definition/match.type';
import { MATCH_OPPONENT } from '@app/page/match/service/match-opponent';
import { gameOf, snapshotOfGame } from '@app/page/match/store/match-game';
import { MatchStore } from '@app/page/match/store/match.store';
import { GameRepository } from '@app/repository/game.repository';

interface Born {
	readonly uuid: string;
	readonly createdAt: Date;
}

@Injectable()
export class MatchPersistenceService {
	private readonly repository = inject(GameRepository);

	private readonly store = inject(MatchStore);

	private readonly opponent = inject(MATCH_OPPONENT);

	private readonly injector = inject(Injector);

	private readonly restored = signal(false);

	private isDestroyed = false;

	private born: Born | undefined;

	readonly isRestored = this.restored.asReadonly();

	constructor() {
		inject(DestroyRef).onDestroy(() => {
			this.isDestroyed = true;
		});
	}

	async open(): Promise<void> {
		const game = await this.repository.findLatest().catch(() => undefined);

		if (this.isDestroyed) {
			return;
		}

		if (undefined !== game) {
			this.born = { uuid: game.uuid, createdAt: game.createdAt };
			this.store.restore(snapshotOfGame(game));
		}

		const opened = this.store.snapshot();

		this.restored.set(true);
		effect(
			() => {
				const snapshot = this.store.snapshot();

				if (opened !== snapshot) {
					this.save(snapshot);
				}
			},
			{ injector: this.injector },
		);
	}

	private save(snapshot: MatchSnapshot): void {
		const { uuid } = snapshot;

		if (undefined === uuid) {
			return;
		}

		const now = new Date();
		const createdAt = uuid === this.born?.uuid ? this.born.createdAt : now;

		this.born = { uuid, createdAt };

		const game = gameOf(snapshot, { uuid, kind: this.opponent.kind, createdAt, updatedAt: now });

		void this.repository.upsert('game', game).catch(() => undefined);
	}
}
