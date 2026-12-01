import type { SyncEntity } from '@chesspecker/api-definitions';

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { PendingRow } from '@app/repository/definition/pending-schema.interface';
import { RepositoryTransaction } from '@app/repository/generic.repository';
import { pendingTable } from '@app/repository/local-data.repository';

export type PendingTransaction = RepositoryTransaction<AppSchema, 'readonly'>;

/**
 * Who a waiting row belongs to. Deals do not name their training: they hang off the round,
 * which does, so those are resolved in a second step.
 */
export interface PendingOwners {
	readonly trainings: Set<string>;
	readonly rounds: Set<string>;
}

export function noOwners(): PendingOwners {
	return { trainings: new Set(), rounds: new Set() };
}

/**
 * The trainings with something to push. The pending index *is* the list, since IndexedDB does
 * not index rows missing the field, so this walks nothing else.
 */
export async function pendingTrainings(
	transaction: PendingTransaction,
): Promise<readonly string[]> {
	const owners = noOwners();

	for (const entity of SYNC_ENTITIES) {
		for (const row of await pendingRows(transaction, entity)) {
			collectOwner(entity, row, owners);
		}
	}

	await resolveOwners(transaction, owners.rounds, owners.trainings);

	return [...owners.trainings];
}

async function pendingRows(
	transaction: PendingTransaction,
	entity: SyncEntity,
): Promise<PendingRow[]> {
	const table = pendingTable(transaction, entity);

	return table.listBy('pendingSince');
}

function collectOwner(entity: SyncEntity, row: PendingRow, owners: PendingOwners): void {
	if ('training' === entity) {
		owners.trainings.add(row.uuid);

		return;
	}

	if (undefined !== row.trainingUuid) {
		owners.trainings.add(row.trainingUuid);

		return;
	}

	if (undefined !== row.roundUuid) {
		owners.rounds.add(row.roundUuid);
	}
}

async function resolveOwners(
	transaction: PendingTransaction,
	keys: ReadonlySet<string>,
	trainings: Set<string>,
): Promise<void> {
	const table = pendingTable(transaction, 'calibrationRound');

	for (const key of keys) {
		const row = await table.find(key);

		if (undefined !== row?.trainingUuid) {
			trainings.add(row.trainingUuid);
		}
	}
}
