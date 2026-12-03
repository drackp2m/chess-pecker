import { Injectable, inject } from '@angular/core';
import type { SyncEntitySummary, SyncPosition } from '@chesspecker/api-definitions';

import { PositionRow } from '@app/repository/definition/position-schema.interface';
import {
	PositionRepository,
	PositionTable,
	findPositionByRef,
} from '@app/repository/position.repository';
import { SyncCursorRepository } from '@app/repository/sync-cursor.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { PositionMapper } from '@app/util/position-mapper';
import { pullPages } from '@app/util/sync/paged-pull';
import { replaceRow } from '@app/util/sync/row-settlement';

@Injectable({
	providedIn: 'root',
})
export class PullPositionsUseCase {
	private readonly repository = inject(PositionRepository);
	private readonly apiSdk = inject(ApiSdkService);
	private readonly cursors = inject(SyncCursorRepository);

	async execute(summary: SyncEntitySummary): Promise<void> {
		await pullPages(
			{
				key: 'position',
				cursors: this.cursors,
				fetch: (query) => this.apiSdk.GET.sync('/position', { query, cancellable: false }),
				merge: (positions) => this.merge(positions),
			},
			summary,
		);
	}

	private async merge(positions: readonly SyncPosition[]): Promise<void> {
		await this.repository.transaction(['position'], 'readwrite', async (transaction) => {
			const table = transaction.table('position');

			for (const remote of positions) {
				await applyRemotePosition(table, remote);
			}
		});
	}
}

async function applyRemotePosition(
	table: PositionTable<'readwrite'>,
	remote: SyncPosition,
): Promise<void> {
	const local =
		(await findPositionByRef(table, remote.uuid)) ??
		(undefined === remote.clientRef ? undefined : await findPositionByRef(table, remote.clientRef));

	if (undefined !== local && isNewerHere(local, remote)) {
		return;
	}

	await replaceRow(table, local, PositionMapper.toRow(remote));
}

function isNewerHere(local: PositionRow, remote: SyncPosition): boolean {
	return (
		undefined !== local.pendingSince &&
		new Date(remote.updatedAt).getTime() <= local.updatedAt.getTime()
	);
}
