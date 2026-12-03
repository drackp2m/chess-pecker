import { Injectable, inject } from '@angular/core';
import type { SyncEntitySummary, SyncGame } from '@chesspecker/api-definitions';

import { GameRepository } from '@app/repository/game.repository';
import { SyncCursorRepository } from '@app/repository/sync-cursor.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { SyncClashStore } from '@app/store/sync-clash.store';
import { applyRemoteGames } from '@app/util/sync/game-merge';
import { pullPages } from '@app/util/sync/paged-pull';

@Injectable({
	providedIn: 'root',
})
export class PullGamesUseCase {
	private readonly repository = inject(GameRepository);
	private readonly apiSdk = inject(ApiSdkService);
	private readonly cursors = inject(SyncCursorRepository);
	private readonly clashes = inject(SyncClashStore);

	async execute(summary: SyncEntitySummary): Promise<void> {
		await pullPages(
			{
				key: 'game',
				cursors: this.cursors,
				fetch: (query) => this.apiSdk.GET.sync('/game', { query, cancellable: false }),
				merge: (games) => this.merge(games),
			},
			summary,
		);
	}

	private async merge(games: readonly SyncGame[]): Promise<void> {
		const discarded = await this.repository.transaction(['game'], 'readwrite', (transaction) =>
			applyRemoteGames(transaction.table('game'), games),
		);

		for (const discard of discarded) {
			this.clashes.report(discard);
		}
	}
}
