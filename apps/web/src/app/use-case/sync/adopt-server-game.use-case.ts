import { Injectable, inject } from '@angular/core';
import type { GameSyncClash, SyncGame } from '@chesspecker/api-definitions';

import { GameRow } from '@app/repository/definition/game-schema.interface';
import { GameRepository, GameTable, findGameByRef } from '@app/repository/game.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { SyncClashStore } from '@app/store/sync-clash.store';
import { GameMapper } from '@app/util/game-mapper';
import { losesPlay } from '@app/util/sync/game-merge';
import { replaceRow } from '@app/util/sync/row-settlement';

export type GameAdoptOutcome = 'adopted' | 'unreachable';

@Injectable({
	providedIn: 'root',
})
export class AdoptServerGameUseCase {
	private readonly repository = inject(GameRepository);
	private readonly apiSdk = inject(ApiSdkService);
	private readonly clashes = inject(SyncClashStore);

	async execute(clash: GameSyncClash): Promise<GameAdoptOutcome> {
		let remote: SyncGame;

		try {
			remote = await this.apiSdk.GET.sync('/game/:uuid', {
				path: { uuid: clash.uuid },
				cancellable: false,
			});
		} catch (error) {
			console.error('Could not bring down the game another device uploaded first', error);

			return 'unreachable';
		}

		const discarded = await this.repository.transaction(['game'], 'readwrite', (transaction) =>
			adopt(transaction.table('game'), clash, remote),
		);

		if (undefined !== discarded) {
			this.clashes.report({ gameUuid: remote.uuid, startedAt: discarded.createdAt });
		}

		return 'adopted';
	}
}

async function adopt(
	table: GameTable<'readwrite'>,
	clash: GameSyncClash,
	remote: SyncGame,
): Promise<GameRow | undefined> {
	const local = await findGameByRef(table, clash.clientRef);
	const row = GameMapper.toRow(remote, local);

	await replaceRow(table, local, row);

	return undefined !== local && losesPlay(local, row) ? local : undefined;
}
