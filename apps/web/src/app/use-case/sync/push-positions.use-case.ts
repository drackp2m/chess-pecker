import { Injectable, inject } from '@angular/core';
import type { PushBatchResult, PushPositionNode } from '@chesspecker/api-definitions';

import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { findGameByRef } from '@app/repository/game.repository';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { PositionMapper } from '@app/util/position-mapper';
import { SyncConfirmCount } from '@app/util/sync/push-settlement';
import { RowBatch, nextRowBatch } from '@app/util/sync/row-batch';
import {
	INTERRUPTED,
	RowPushPass,
	RowPushReport,
	STOPPED,
	progressed,
	pushRowBatches,
} from '@app/util/sync/row-push';
import { refuseBatch, settleBatch } from '@app/util/sync/row-settlement';
import { linkParents, linkedNode } from '@app/util/sync/sync-parent';
import { sendSyncPush } from '@app/util/sync/sync-send';

type PositionBatch = RowBatch<PositionRow, PushPositionNode>;

const ORPHAN_REASON = 'its game was refused';

@Injectable({
	providedIn: 'root',
})
export class PushPositionsUseCase {
	private readonly repository = inject(LocalDataRepository);
	private readonly apiSdk = inject(ApiSdkService);

	async execute(): Promise<RowPushReport> {
		return pushRowBatches({
			next: () => this.nextBatch(),
			orphan: (rows) => this.refuse(rows, ORPHAN_REASON),
			push: (batch) => this.pushBatch(batch),
		});
	}

	private async nextBatch(): Promise<PositionBatch> {
		return this.repository.transaction(['position', 'game'], 'readonly', async (transaction) => {
			const pending = await transaction.table('position').listBy('pendingSince');
			const links = await linkParents(
				pending,
				(position) => position.sourceGameUuid,
				(ref) => findGameByRef(transaction.table('game'), ref),
			);

			return nextRowBatch(pending, (position) =>
				linkedNode(links, position, PositionMapper.toNode),
			);
		});
	}

	private async pushBatch(batch: PositionBatch): Promise<RowPushPass> {
		const answer = await sendSyncPush(
			() => this.apiSdk.POST.sync('/position', { params: { positions: [...batch.nodes] } }),
			() => undefined,
		);

		switch (answer.kind) {
			case 'answered':
				return progressed(await this.settle(batch.rows, answer.result));
			case 'refused':
				return progressed(await this.refuse(batch.rows, answer.reason));
			case 'unreachable':
				return INTERRUPTED;
			case 'clash':
			case 'outdated':
				return STOPPED;
		}
	}

	private async settle(
		rows: readonly PositionRow[],
		result: PushBatchResult,
	): Promise<SyncConfirmCount> {
		return this.repository.transaction(['position'], 'readwrite', (transaction) =>
			settleBatch(transaction.table('position'), rows, result),
		);
	}

	private async refuse(rows: readonly PositionRow[], reason: string): Promise<SyncConfirmCount> {
		return this.repository.transaction(['position'], 'readwrite', (transaction) =>
			refuseBatch(transaction.table('position'), rows, reason),
		);
	}
}
