import type { SyncEntity } from '@chesspecker/api-definitions';

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { PendingRow } from '@app/repository/definition/pending-schema.interface';
import { RepositoryTransaction } from '@app/repository/generic.repository';
import { pendingTable } from '@app/repository/local-data.repository';

export type PendingTransaction = RepositoryTransaction<AppSchema, 'readonly'>;

/**
 * The trainings with something to push. The pending index *is* the list, since IndexedDB does
 * not index rows missing the field, so this walks nothing else.
 */
export async function pendingTrainings(
	transaction: PendingTransaction,
): Promise<readonly string[]> {
	const trainings = new Set<string>();

	for (const entity of SYNC_ENTITIES) {
		for (const row of await pendingRows(transaction, entity)) {
			const owner = 'training' === entity ? row.uuid : row.trainingUuid;

			if (undefined !== owner) {
				trainings.add(owner);
			}
		}
	}

	return [...trainings];
}

async function pendingRows(
	transaction: PendingTransaction,
	entity: SyncEntity,
): Promise<PendingRow[]> {
	const table = pendingTable(transaction, entity);

	return table.listBy('pendingSince');
}
