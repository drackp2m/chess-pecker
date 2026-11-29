import { Injectable, inject } from '@angular/core';

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { LocalDataRepository, pendingTable } from '@app/repository/local-data.repository';
import { TrainingTreePush } from '@app/use-case/sync/build-training-push.use-case';
import {
	SETTLE_STORES,
	SyncConfirmCount,
	refusing,
	settleRow,
} from '@app/util/sync/push-settlement';

/**
 * A 4xx over the whole tree is not a data clash but a request the server will never take,
 * so everything inside it stops being retried.
 */
@Injectable({
	providedIn: 'root',
})
export class RejectPushUseCase {
	private readonly repository = inject(LocalDataRepository);

	async execute(push: TrainingTreePush, reason: string): Promise<SyncConfirmCount> {
		const rejectedAt = new Date();

		return this.repository.transaction(SETTLE_STORES, 'readwrite', async (transaction) => {
			let count = 0;

			for (const entity of SYNC_ENTITIES) {
				const table = pendingTable(transaction, entity);

				for (const [uuid, sentAt] of push.manifest[entity]) {
					count += await settleRow(table, uuid, refusing(sentAt, rejectedAt, reason));
				}
			}

			return { confirmed: 0, rejected: count };
		});
	}
}
