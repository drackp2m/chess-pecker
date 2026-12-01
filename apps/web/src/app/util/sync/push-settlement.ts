import { StoreNames } from 'idb';

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { PendingRow, PendingTable } from '@app/repository/definition/pending-schema.interface';
import { confirmed, rejected } from '@app/util/sync/local-record';
import { SENT_OPEN } from '@app/util/sync/sync-manifest';

export interface SyncConfirmCount {
	readonly confirmed: number;
	readonly rejected: number;
}

export type Settle = (row: PendingRow) => PendingRow | undefined;

export const SETTLE_STORES: StoreNames<AppSchema>[] = [...SYNC_ENTITIES];

export const NOTHING_SETTLED: SyncConfirmCount = { confirmed: 0, rejected: 0 };

export function addSettled(left: SyncConfirmCount, right: SyncConfirmCount): SyncConfirmCount {
	return {
		confirmed: left.confirmed + right.confirmed,
		rejected: left.rejected + right.rejected,
	};
}

/** `0` when the row is gone: another tab may have taken it while the push was in flight. */
export async function settleRow(
	table: PendingTable<'readwrite'>,
	uuid: string,
	settle: Settle,
): Promise<number> {
	const row = await table.find(uuid);
	const settled = undefined === row ? undefined : settle(row);

	if (undefined === settled) {
		return 0;
	}

	await table.upsert(settled);

	return 1;
}

export function sealing(sentAt: number, syncedAt: Date): Settle {
	return (row) => (isAsSent(row, sentAt) ? confirmed(row, syncedAt) : { ...row, syncedAt });
}

export function refusing(sentAt: number, rejectedAt: Date, reason: string): Settle {
	return (row) =>
		SENT_OPEN === sentAt || isAsSent(row, sentAt) ? rejected(row, rejectedAt, reason) : undefined;
}

function isAsSent(row: PendingRow, sentAt: number): boolean {
	return row.updatedAt.getTime() === sentAt;
}
