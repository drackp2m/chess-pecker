import { Injectable, inject } from '@angular/core';
import type { GameSyncClash, PushBatchResult, PushGameNode } from '@chesspecker/api-definitions';

import { GameRow } from '@app/repository/definition/game-schema.interface';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import { findPositionByRef } from '@app/repository/position.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { AdoptServerGameUseCase } from '@app/use-case/sync/adopt-server-game.use-case';
import { GameMapper } from '@app/util/game-mapper';
import { SyncConfirmCount } from '@app/util/sync/push-settlement';
import { RowBatch, nextRowBatch } from '@app/util/sync/row-batch';
import {
	CARRY_ON,
	INTERRUPTED,
	RowPushPass,
	RowPushReport,
	STOPPED,
	progressed,
	pushRowBatches,
} from '@app/util/sync/row-push';
import { refuseBatch, settleBatch } from '@app/util/sync/row-settlement';
import { readGameSyncClash } from '@app/util/sync/sync-clash';
import { linkParents, linkedNode } from '@app/util/sync/sync-parent';
import { sendSyncPush } from '@app/util/sync/sync-send';

type GameBatch = RowBatch<GameRow, PushGameNode>;

const ORPHAN_REASON = 'its start position was refused';

@Injectable({
	providedIn: 'root',
})
export class PushGamesUseCase {
	private readonly repository = inject(LocalDataRepository);
	private readonly apiSdk = inject(ApiSdkService);
	private readonly adoptServerGameUseCase = inject(AdoptServerGameUseCase);

	async execute(): Promise<RowPushReport> {
		return pushRowBatches({
			next: () => this.nextBatch(),
			orphan: (rows) => this.refuse(rows, ORPHAN_REASON),
			push: (batch) => this.pushBatch(batch),
		});
	}

	private async nextBatch(): Promise<GameBatch> {
		return this.repository.transaction(['game', 'position'], 'readonly', async (transaction) => {
			const pending = await transaction.table('game').listBy('pendingSince');
			const links = await linkParents(
				pending,
				(game) => game.startPositionUuid,
				(ref) => findPositionByRef(transaction.table('position'), ref),
			);

			return nextRowBatch(pending, (game) => linkedNode(links, game, GameMapper.toNode));
		});
	}

	private async pushBatch(batch: GameBatch): Promise<RowPushPass> {
		const answer = await sendSyncPush(
			() => this.apiSdk.POST.sync('/game', { params: { games: [...batch.nodes] } }),
			readGameSyncClash,
		);

		switch (answer.kind) {
			case 'answered':
				return progressed(await this.settle(batch.rows, answer.result));
			case 'refused':
				return progressed(await this.refuse(batch.rows, answer.reason));
			case 'clash':
				return this.adopt(answer.clash);
			case 'unreachable':
				return INTERRUPTED;
			case 'outdated':
				return STOPPED;
		}
	}

	private async adopt(clash: GameSyncClash | undefined): Promise<RowPushPass> {
		if (undefined === clash) {
			return STOPPED;
		}

		const outcome = await this.adoptServerGameUseCase.execute(clash);

		return 'unreachable' === outcome ? INTERRUPTED : CARRY_ON;
	}

	private async settle(
		rows: readonly GameRow[],
		result: PushBatchResult,
	): Promise<SyncConfirmCount> {
		return this.repository.transaction(['game'], 'readwrite', (transaction) =>
			settleBatch(transaction.table('game'), rows, result),
		);
	}

	private async refuse(rows: readonly GameRow[], reason: string): Promise<SyncConfirmCount> {
		return this.repository.transaction(['game'], 'readwrite', (transaction) =>
			refuseBatch(transaction.table('game'), rows, reason),
		);
	}
}
