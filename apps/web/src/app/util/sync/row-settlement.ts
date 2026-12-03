import type { PushBatchResult } from '@chesspecker/api-definitions';

import { SyncableRow, confirmed, rejected } from '@app/util/sync/local-record';
import { NOTHING_SETTLED, SyncConfirmCount, addSettled } from '@app/util/sync/push-settlement';

export interface SettlementTable<R extends SyncableRow> {
	find(key: string): Promise<R | undefined>;
	upsert(value: R): Promise<R>;
	delete(key: string): Promise<void>;
}

const ONE_CONFIRMED: SyncConfirmCount = { confirmed: 1, rejected: 0 };

const ONE_REJECTED: SyncConfirmCount = { confirmed: 0, rejected: 1 };

export async function sealRow<R extends SyncableRow>(
	table: SettlementTable<R>,
	sent: R,
	uuid: string,
	syncedAt: Date,
): Promise<SyncConfirmCount> {
	const current = await table.find(sent.uuid);

	if (undefined === current) {
		return NOTHING_SETTLED;
	}

	const sealed = isAsSent(current, sent) ? confirmed(current, syncedAt) : { ...current, syncedAt };

	await replaceRow(table, current, { ...sealed, uuid });

	return ONE_CONFIRMED;
}

export async function refuseRow<R extends SyncableRow>(
	table: SettlementTable<R>,
	sent: R,
	rejectedAt: Date,
	reason: string,
): Promise<SyncConfirmCount> {
	const current = await table.find(sent.uuid);

	if (undefined === current || !isAsSent(current, sent)) {
		return NOTHING_SETTLED;
	}

	await table.upsert(rejected(current, rejectedAt, reason));

	return ONE_REJECTED;
}

export async function replaceRow<R extends SyncableRow>(
	table: SettlementTable<R>,
	current: R | undefined,
	row: R,
): Promise<void> {
	if (undefined !== current && current.uuid !== row.uuid) {
		await table.delete(current.uuid);
	}

	await table.upsert(row);
}

function isAsSent(current: SyncableRow, sent: SyncableRow): boolean {
	return current.updatedAt.getTime() === sent.updatedAt.getTime();
}

export async function settleBatch<R extends SyncableRow>(
	table: SettlementTable<R>,
	rows: readonly R[],
	result: PushBatchResult,
): Promise<SyncConfirmCount> {
	const syncedAt = new Date(result.receivedAt);
	const rejectedAt = new Date();
	const reasons = new Map(result.rejected.map((refusal) => [refusal.clientRef, refusal.reason]));
	let settled = NOTHING_SETTLED;

	for (const sent of rows) {
		const clientRef = sent.clientRef ?? sent.uuid;
		const reason = reasons.get(clientRef);
		const uuid = result.uuids[clientRef];

		if (undefined !== reason) {
			settled = addSettled(settled, await refuseRow(table, sent, rejectedAt, reason));
		} else if (undefined !== uuid) {
			settled = addSettled(settled, await sealRow(table, sent, uuid, syncedAt));
		}
	}

	return settled;
}

export async function refuseBatch<R extends SyncableRow>(
	table: SettlementTable<R>,
	rows: readonly R[],
	reason: string,
): Promise<SyncConfirmCount> {
	const rejectedAt = new Date();
	let settled = NOTHING_SETTLED;

	for (const sent of rows) {
		settled = addSettled(settled, await refuseRow(table, sent, rejectedAt, reason));
	}

	return settled;
}
