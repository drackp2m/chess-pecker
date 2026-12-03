import { Injectable, inject } from '@angular/core';
import type { SyncEntitySummary, SyncGame } from '@chesspecker/api-definitions';

import { SyncCursorRow } from '@app/repository/definition/sync-cursor-schema.interface';
import { GameRepository } from '@app/repository/game.repository';
import { SyncCursorRepository } from '@app/repository/sync-cursor.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { SyncClashStore } from '@app/store/sync-clash.store';
import { applyRemoteGames } from '@app/util/sync/game-merge';

const PAGE_SIZE = 200;

const MAX_PAGES = 200;

interface GamePage {
	readonly since: string | undefined;
	readonly after: string | undefined;
}

@Injectable({
	providedIn: 'root',
})
export class PullGamesUseCase {
	private readonly repository = inject(GameRepository);
	private readonly apiSdk = inject(ApiSdkService);
	private readonly cursors = inject(SyncCursorRepository);
	private readonly clashes = inject(SyncClashStore);

	async execute(summary: SyncEntitySummary): Promise<void> {
		const stored = await this.cursors.find('syncCursor', 'game');

		if (!isBehind(stored, summary)) {
			return;
		}

		if (await this.walk(stored?.cursor ?? undefined)) {
			await this.cursors.upsertCursor('game', { cursor: summary.cursor, count: summary.count });
		}
	}

	private async walk(since: string | undefined): Promise<boolean> {
		let page: GamePage = { since, after: undefined };

		for (let request = 0; request < MAX_PAGES; request += 1) {
			const games = await this.apiSdk.GET.sync('/game', {
				query: {
					...(undefined === page.since ? {} : { since: page.since }),
					...(undefined === page.after ? {} : { after: page.after }),
					limit: PAGE_SIZE,
				},
				cancellable: false,
			});

			await this.merge(games);

			const last = games.at(-1);

			if (games.length < PAGE_SIZE || undefined === last) {
				return true;
			}

			page = { since: last.receivedAt, after: last.uuid };
			await this.cursors.upsertCursor('game', { cursor: last.receivedAt });
		}

		return false;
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

function isBehind(local: SyncCursorRow | undefined, remote: SyncEntitySummary): boolean {
	if (null === remote.cursor && 0 === remote.count) {
		return false;
	}

	return (local?.cursor ?? null) !== remote.cursor || (local?.count ?? 0) !== remote.count;
}
