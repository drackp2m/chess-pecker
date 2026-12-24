import { Injectable, inject } from '@angular/core';
import type { SyncEntitySummary } from '@chesspecker/api-definitions';

import { SyncCursorRepository } from '@app/repository/sync-cursor.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { SaveFriendGamesUseCase } from '@app/use-case/save-friend-games.use-case';
import { pullPages } from '@app/util/sync/paged-pull';

@Injectable({
	providedIn: 'root',
})
export class PullFriendGamesUseCase {
	private readonly apiSdk = inject(ApiSdkService);
	private readonly cursors = inject(SyncCursorRepository);
	private readonly saveFriendGamesUseCase = inject(SaveFriendGamesUseCase);

	async execute(summary: SyncEntitySummary): Promise<void> {
		await pullPages(
			{
				key: 'friendGame',
				cursors: this.cursors,
				fetch: (query) => this.apiSdk.GET.sync('/friend-game', { query, cancellable: false }),
				merge: (games) => this.saveFriendGamesUseCase.execute(games),
			},
			summary,
		);
	}
}
