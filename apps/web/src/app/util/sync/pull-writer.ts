import type { SyncEntity } from '@chesspecker/api-definitions';

import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { RepositoryTransaction } from '@app/repository/generic.repository';
import { pendingTable } from '@app/repository/local-data.repository';
import { SyncableRow } from '@app/util/sync/local-record';

export type PullTransaction = RepositoryTransaction<AppSchema, 'readwrite'>;

export async function absorbRow(
	transaction: PullTransaction,
	entity: SyncEntity,
	row: SyncableRow | undefined,
): Promise<number> {
	if (undefined === row) {
		return 0;
	}

	const table = pendingTable(transaction, entity);
	const stored = await table.find(row.uuid);

	if (undefined !== stored?.pendingSince) {
		return 0;
	}

	await table.upsert(row);

	return 1;
}

export async function absorbRows(
	transaction: PullTransaction,
	entity: SyncEntity,
	rows: readonly (SyncableRow | undefined)[],
): Promise<number> {
	let written = 0;

	for (const row of rows) {
		written += await absorbRow(transaction, entity, row);
	}

	return written;
}
