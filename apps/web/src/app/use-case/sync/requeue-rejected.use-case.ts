import { Injectable, inject } from '@angular/core';

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import {
	LocalDataRepository,
	SYNC_STORES,
	pendingTable,
} from '@app/repository/local-data.repository';
import { requeued } from '@app/util/sync/local-record';

@Injectable({
	providedIn: 'root',
})
export class RequeueRejectedUseCase {
	private readonly repository = inject(LocalDataRepository);

	async execute(): Promise<number> {
		const pendingSince = new Date();

		return this.repository.transaction(SYNC_STORES, 'readwrite', async (transaction) => {
			let count = 0;

			for (const entity of SYNC_ENTITIES) {
				const table = pendingTable(transaction, entity);
				const rejected = await table.listBy('rejectedAt');

				await table.upsertMany(rejected.map((row) => requeued(row, pendingSince)));
				count += rejected.length;
			}

			return count;
		});
	}
}
