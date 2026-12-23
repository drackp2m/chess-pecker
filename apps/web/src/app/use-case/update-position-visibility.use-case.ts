import { Injectable, inject } from '@angular/core';
import type { Visibility } from '@chesspecker/api-definitions';

import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { PositionRepository, findPositionByRef } from '@app/repository/position.repository';
import { SyncStore } from '@app/store/sync.store';

@Injectable({
	providedIn: 'root',
})
export class UpdatePositionVisibilityUseCase {
	private readonly repository = inject(PositionRepository);
	private readonly syncStore = inject(SyncStore);

	async execute(uuid: string, visibility: Visibility | null): Promise<PositionRow> {
		const row = await this.write(uuid, visibility);

		void this.upload(row.uuid).catch((error: unknown) => {
			console.error('Could not upload the visibility of a position', error);
		});

		return row;
	}

	private async write(uuid: string, visibility: Visibility | null): Promise<PositionRow> {
		return this.repository.transaction(['position'], 'readwrite', async (transaction) => {
			const table = transaction.table('position');
			const current = await findPositionByRef(table, uuid);

			if (undefined === current) {
				throw new Error(`There is no position ${uuid} on this device`);
			}

			return current.visibility === visibility ? current : table.upsert(moved(current, visibility));
		});
	}

	private async upload(uuid: string): Promise<void> {
		await this.syncStore.push();

		const row = await this.repository.findByRef(uuid);

		if (undefined === row?.pendingSince) {
			return;
		}

		if (this.syncStore.isSyncing()) {
			await this.syncStore.sync();
		}

		await this.syncStore.push();
	}
}

function moved(row: PositionRow, visibility: Visibility | null): PositionRow {
	const updatedAt = new Date(Math.max(Date.now(), row.updatedAt.getTime() + 1));

	return {
		...row,
		visibility,
		updatedAt,
		...(undefined === row.rejectedAt ? { pendingSince: row.pendingSince ?? updatedAt } : {}),
	};
}
