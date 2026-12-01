import type { SyncEntity } from '@chesspecker/api-definitions';
import { StoreNames } from 'idb';

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { AttemptDraftRow } from '@app/repository/definition/attempt-draft-schema.interface';
import { PendingRow } from '@app/repository/definition/pending-schema.interface';
import {
	CalibrationRoundRow,
	TrainingCycleRow,
} from '@app/repository/definition/training-schema.interface';
import { RepositoryTransaction } from '@app/repository/generic.repository';
import { pendingTable } from '@app/repository/local-data.repository';
import { withdrawn } from '@app/util/sync/local-record';

export type DiscardTransaction = RepositoryTransaction<AppSchema, 'readwrite'>;

export const DISCARD_STORES: StoreNames<AppSchema>[] = [
	...SYNC_ENTITIES,
	'attemptDraft',
	'attemptCursor',
];

type Verdict = 'keep' | 'drop' | 'withdraw';

interface Dropped {
	readonly rounds: Set<string>;
	readonly items: Set<string>;
}

export async function discardPendingTree(
	transaction: DiscardTransaction,
	trainingUuid: string,
): Promise<void> {
	const training = await transaction.table('training').find(trainingUuid);

	if (undefined === training) {
		return;
	}

	if (undefined === training.syncedAt) {
		await dropTree(transaction, trainingUuid);

		return;
	}

	const dropped: Dropped = { rounds: new Set(), items: new Set() };
	const goals = await transaction.table('trainingGoal').listBy('trainingUuid', trainingUuid);
	const set = await transaction.table('trainingPuzzle').listBy('trainingUuid', trainingUuid);

	await settle(transaction, 'training', training);
	await settleRows(transaction, 'trainingGoal', goals);
	await settleRows(transaction, 'trainingPuzzle', set);
	await settleRounds(transaction, trainingUuid, dropped);
	await settleCycles(transaction, trainingUuid, dropped);
	await settleAttempts(transaction, trainingUuid, dropped);
	await transaction.table('attemptCursor').delete(trainingUuid);
}

export async function dropTree(
	transaction: DiscardTransaction,
	trainingUuid: string,
): Promise<void> {
	const goals = await transaction.table('trainingGoal').listBy('trainingUuid', trainingUuid);
	const set = await transaction.table('trainingPuzzle').listBy('trainingUuid', trainingUuid);
	const attempts = await transaction.table('attempt').listBy('trainingUuid', trainingUuid);

	await dropBranches(transaction, trainingUuid);
	await dropRows(transaction, 'trainingGoal', goals);
	await dropRows(transaction, 'trainingPuzzle', set);
	await dropRows(transaction, 'attempt', attempts);
	await dropDrafts(transaction, trainingUuid);
	await transaction.table('attemptCursor').delete(trainingUuid);
	await transaction.table('training').delete(trainingUuid);
}

export async function dropOrphanDrafts(
	transaction: DiscardTransaction,
	trainingUuid: string,
): Promise<void> {
	const table = transaction.table('attemptDraft');

	for (const draft of await table.list()) {
		if (trainingUuid === draft.trainingUuid && !(await hasSlot(transaction, draft))) {
			await table.delete(draft.slotId);
		}
	}
}

async function dropBranches(transaction: DiscardTransaction, trainingUuid: string): Promise<void> {
	const rounds = await transaction.table('calibrationRound').listBy('trainingUuid', trainingUuid);
	const cycles = await transaction.table('cycle').listBy('trainingUuid', trainingUuid);

	for (const round of rounds) {
		await dropRows(transaction, 'calibrationPuzzle', await listDealt(transaction, round));
	}

	for (const cycle of cycles) {
		await dropRows(transaction, 'cycleItem', await listItems(transaction, cycle));
	}

	await dropRows(transaction, 'calibrationRound', rounds);
	await dropRows(transaction, 'cycle', cycles);
}

async function settleRounds(
	transaction: DiscardTransaction,
	trainingUuid: string,
	dropped: Dropped,
): Promise<void> {
	const rounds = await transaction.table('calibrationRound').listBy('trainingUuid', trainingUuid);

	for (const round of rounds) {
		const dealt = await listDealt(transaction, round);

		if ('drop' === (await settle(transaction, 'calibrationRound', round))) {
			dropped.rounds.add(round.uuid);
			await dropRows(transaction, 'calibrationPuzzle', dealt);
		} else {
			await settleRows(transaction, 'calibrationPuzzle', dealt);
		}
	}
}

async function settleCycles(
	transaction: DiscardTransaction,
	trainingUuid: string,
	dropped: Dropped,
): Promise<void> {
	const cycles = await transaction.table('cycle').listBy('trainingUuid', trainingUuid);

	for (const cycle of cycles) {
		const items = await listItems(transaction, cycle);
		const isDropped = 'drop' === (await settle(transaction, 'cycle', cycle));

		if (isDropped) {
			await dropRows(transaction, 'cycleItem', items);
		}

		for (const item of items) {
			if (isDropped || 'drop' === (await settle(transaction, 'cycleItem', item))) {
				dropped.items.add(item.uuid);
			}
		}
	}
}

async function settleAttempts(
	transaction: DiscardTransaction,
	trainingUuid: string,
	dropped: Dropped,
): Promise<void> {
	const table = transaction.table('attempt');

	for (const attempt of await table.listBy('trainingUuid', trainingUuid)) {
		const isOrphan =
			(undefined !== attempt.roundUuid && dropped.rounds.has(attempt.roundUuid)) ||
			(undefined !== attempt.cycleItemUuid && dropped.items.has(attempt.cycleItemUuid));

		if (isOrphan) {
			await table.delete(attempt.uuid);
		} else {
			await settle(transaction, 'attempt', attempt);
		}
	}
}

async function settleRows(
	transaction: DiscardTransaction,
	entity: SyncEntity,
	rows: readonly PendingRow[],
): Promise<void> {
	for (const row of rows) {
		await settle(transaction, entity, row);
	}
}

async function settle(
	transaction: DiscardTransaction,
	entity: SyncEntity,
	row: PendingRow,
): Promise<Verdict> {
	const verdict = toVerdict(row);
	const table = pendingTable(transaction, entity);

	if ('drop' === verdict) {
		await table.delete(row.uuid);
	}

	if ('withdraw' === verdict) {
		await table.upsert(withdrawn(row));
	}

	return verdict;
}

function toVerdict(row: PendingRow): Verdict {
	if (undefined === row.pendingSince) {
		return 'keep';
	}

	return undefined === row.syncedAt ? 'drop' : 'withdraw';
}

async function dropRows(
	transaction: DiscardTransaction,
	entity: SyncEntity,
	rows: readonly PendingRow[],
): Promise<void> {
	await pendingTable(transaction, entity).deleteMany(rows.map((row) => row.uuid));
}

async function dropDrafts(transaction: DiscardTransaction, trainingUuid: string): Promise<void> {
	const table = transaction.table('attemptDraft');
	const drafts = await table.list();

	await table.deleteMany(
		drafts.filter((draft) => trainingUuid === draft.trainingUuid).map((draft) => draft.slotId),
	);
}

async function hasSlot(transaction: DiscardTransaction, draft: AttemptDraftRow): Promise<boolean> {
	if (undefined !== draft.cycleItemUuid) {
		return undefined !== (await transaction.table('cycleItem').find(draft.cycleItemUuid));
	}

	if (undefined !== draft.roundUuid) {
		return undefined !== (await transaction.table('calibrationRound').find(draft.roundUuid));
	}

	return true;
}

async function listDealt(
	transaction: DiscardTransaction,
	round: CalibrationRoundRow,
): Promise<PendingRow[]> {
	return transaction.table('calibrationPuzzle').listBy('roundUuid', round.uuid);
}

async function listItems(
	transaction: DiscardTransaction,
	cycle: TrainingCycleRow,
): Promise<PendingRow[]> {
	return transaction.table('cycleItem').listBy('cycleUuid', cycle.uuid);
}
