import { Injectable, inject } from '@angular/core';
import type { SyncEntity } from '@chesspecker/api-definitions';
import { StoreNames } from 'idb';

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { AttemptDraftRow } from '@app/repository/definition/attempt-draft-schema.interface';
import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { RepositoryTable, RepositoryTransaction } from '@app/repository/generic.repository';
import { LocalDataRepository, pendingTable } from '@app/repository/local-data.repository';
import { currentKey } from '@app/repository/local-key.repository';
import { rejected } from '@app/util/sync/local-record';
import { AttemptDraftMapper } from '@app/util/training/attempt-draft-mapper';

type RepairTransaction = RepositoryTransaction<AppSchema, 'readwrite'>;

type RepairTable<K extends StoreNames<AppSchema>> = RepositoryTable<AppSchema, K, 'readwrite'>;

type ReferenceField =
	'trainingUuid' | 'roundUuid' | 'cycleUuid' | 'trainingPuzzleUuid' | 'cycleItemUuid';

type ReferringRow = Readonly<Partial<Record<ReferenceField, string>>>;

interface Reference {
	readonly field: ReferenceField;
	readonly parent: SyncEntity;
}

interface Slot {
	readonly puzzleUuid: string;
	readonly roundUuid?: string;
	readonly cycleItemUuid?: string;
}

const TRAINING: Reference = { field: 'trainingUuid', parent: 'training' };

const ROUND: Reference = { field: 'roundUuid', parent: 'calibrationRound' };

const CYCLE_ITEM: Reference = { field: 'cycleItemUuid', parent: 'cycleItem' };

const REFERENCES: Readonly<Record<SyncEntity, readonly Reference[]>> = {
	training: [],
	trainingGoal: [TRAINING],
	calibrationRound: [TRAINING],
	calibrationPuzzle: [ROUND],
	trainingPuzzle: [TRAINING],
	cycle: [TRAINING],
	cycleItem: [
		{ field: 'cycleUuid', parent: 'cycle' },
		{ field: 'trainingPuzzleUuid', parent: 'trainingPuzzle' },
	],
	attempt: [TRAINING, ROUND, CYCLE_ITEM],
};

const DRAFT_REFERENCES: readonly Reference[] = [TRAINING, ROUND, CYCLE_ITEM];

const REPAIR_STORES: StoreNames<AppSchema>[] = [...SYNC_ENTITIES, 'attemptDraft'];

@Injectable({
	providedIn: 'root',
})
export class OrphanRepairUseCase {
	private readonly repository = inject(LocalDataRepository);

	async execute(): Promise<number> {
		const rejectedAt = new Date();

		return this.repository.transaction(REPAIR_STORES, 'readwrite', async (transaction) => {
			let repaired = 0;

			for (const entity of SYNC_ENTITIES) {
				repaired +=
					'attempt' === entity
						? await repairAttempts(transaction, rejectedAt)
						: await repairRows(transaction, entity);
			}

			return repaired + (await repairDrafts(transaction));
		});
	}
}

async function repairRows(transaction: RepairTransaction, entity: SyncEntity): Promise<number> {
	const table = pendingTable(transaction, entity);
	let repaired = 0;

	for (const row of await table.listBy('pendingSince')) {
		const moved = await reattach(transaction, row, REFERENCES[entity]);

		if (moved !== row) {
			await table.upsert(moved);
			repaired += 1;
		}
	}

	return repaired;
}

async function repairAttempts(transaction: RepairTransaction, rejectedAt: Date): Promise<number> {
	const attempts = transaction.table('attempt');
	let repaired = 0;

	for (const row of await attempts.listBy('pendingSince')) {
		const moved = await reattach(transaction, row, REFERENCES.attempt);

		if (moved === row) {
			continue;
		}

		const holder = isSameSlot(row, moved) ? undefined : await slotHolder(attempts, moved);

		await attempts.upsert(
			undefined === holder
				? moved
				: rejected(moved, rejectedAt, `slot already played by \`${holder}\``),
		);
		repaired += 1;
	}

	return repaired;
}

async function repairDrafts(transaction: RepairTransaction): Promise<number> {
	const drafts = transaction.table('attemptDraft');
	const attempts = transaction.table('attempt');
	let repaired = 0;

	for (const row of await drafts.list()) {
		const moved = await reattach(transaction, row, DRAFT_REFERENCES);

		if (moved === row) {
			continue;
		}

		await drafts.delete(row.slotId);
		await placeDraft(drafts, attempts, { ...moved, slotId: AttemptDraftMapper.toSlotId(moved) });
		repaired += 1;
	}

	return repaired;
}

async function placeDraft(
	drafts: RepairTable<'attemptDraft'>,
	attempts: RepairTable<'attempt'>,
	draft: AttemptDraftRow,
): Promise<void> {
	if (undefined !== (await slotHolder(attempts, draft))) {
		return;
	}

	const existing = await drafts.find(draft.slotId);

	if (undefined === existing || existing.updatedAt.getTime() < draft.updatedAt.getTime()) {
		await drafts.upsert(draft);
	}
}

async function reattach<T extends ReferringRow>(
	transaction: RepairTransaction,
	row: T,
	references: readonly Reference[],
): Promise<T> {
	let moved = row;

	for (const { field, parent } of references) {
		const uuid: string | undefined = row[field];

		if (undefined === uuid) {
			continue;
		}

		const key = await currentKey(transaction, parent, uuid);

		if (key !== uuid) {
			moved = { ...moved, [field]: key };
		}
	}

	return moved;
}

function isSameSlot(row: AttemptRow, moved: AttemptRow): boolean {
	return row.roundUuid === moved.roundUuid && row.cycleItemUuid === moved.cycleItemUuid;
}

async function slotHolder(
	attempts: RepairTable<'attempt'>,
	slot: Slot,
): Promise<string | undefined> {
	if (undefined !== slot.cycleItemUuid) {
		return (await attempts.findBy('cycleItemUuid', slot.cycleItemUuid))?.uuid;
	}

	if (undefined === slot.roundUuid) {
		return undefined;
	}

	return (await attempts.findBy('roundUuid-puzzleUuid', [slot.roundUuid, slot.puzzleUuid]))?.uuid;
}
