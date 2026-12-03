import { Injectable, Injector, effect, inject } from '@angular/core';

import { MatchSnapshot } from '@app/definition/match.type';
import { GameIdentity, gameOf, snapshotOfGame } from '@app/page/play/store/match-game';
import { MatchStore } from '@app/page/play/store/match.store';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { GameRepository } from '@app/repository/game.repository';

@Injectable()
export class MatchPersistenceService {
	private readonly repository = inject(GameRepository);

	private readonly store = inject(MatchStore);

	private readonly injector = inject(Injector);

	open(game: GameRow): void {
		const identity: GameIdentity = {
			uuid: game.uuid,
			kind: game.kind,
			createdAt: game.createdAt,
			updatedAt: game.updatedAt,
		};

		this.store.restore(snapshotOfGame(game));

		const opened = this.store.snapshot();

		effect(
			() => {
				const snapshot = this.store.snapshot();

				if (opened !== snapshot) {
					this.save(snapshot, identity);
				}
			},
			{ injector: this.injector },
		);
	}

	private save(snapshot: MatchSnapshot, identity: GameIdentity): void {
		const game = gameOf(snapshot, { ...identity, updatedAt: new Date() });

		void this.repository
			.save(game)
			.then((saved) => {
				if ('stale' === saved.kind) {
					this.store.restore(snapshotOfGame(saved.game));
				}
			})
			.catch(() => undefined);
	}
}
