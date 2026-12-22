import { IDBPObjectStore, IDBPTransaction, StoreNames } from 'idb';

import { AppSchemaV26, AppSchemaV27 } from '@app/repository/definition/app-schema.interface';
import {
	AttemptDraftRowV26,
	AttemptDraftRowV33,
} from '@app/repository/definition/attempt-draft-schema.interface';
import { AttemptRowV26, AttemptRowV33 } from '@app/repository/definition/attempt-schema.interface';
import { LocalRecord } from '@app/repository/definition/local-record.interface';
import { Migration } from '@app/repository/definition/migration.interface';
import {
	CycleItemRowV26,
	TrainingCycleRow,
	TrainingCycleRowV26,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';

type VersionChange = IDBPTransaction<AppSchemaV26, StoreNames<AppSchemaV26>[], 'versionchange'>;

type NextStore<K extends StoreNames<AppSchemaV27>> = IDBPObjectStore<
	AppSchemaV27,
	StoreNames<AppSchemaV27>[],
	K,
	'versionchange'
>;

interface Keyed extends LocalRecord {
	readonly uuid: string;
}

interface Slot {
	readonly cycleUuid: string;
	readonly position: number;
}

type Slots = ReadonlyMap<string, Slot>;

const UNPLACED_REASON = 'its cycle slot is not on this device';

export const listSetAndCycleOrderMigration: Migration<AppSchemaV26> = {
	version: 27,
	kind: 'data',
	description: 'list the set and each cycle order, and place attempts by cycle and position',
	apply: async ({ database, transaction }) => {
		await listSets(transaction);

		const slots = await listOrders(transaction);

		await placeAttempts(transaction, slots);
		await placeDrafts(transaction, slots);
		await dropCursors(transaction);

		const attempt = transaction.objectStore('attempt');

		attempt.deleteIndex('cycleItemUuid');
		(attempt as unknown as NextStore<'attempt'>).createIndex('cycleUuid-position', [
			'cycleUuid',
			'position',
		]);

		database.deleteObjectStore('trainingPuzzle');
		database.deleteObjectStore('cycleItem');
	},
};

async function listSets(transaction: VersionChange): Promise<void> {
	const trainings = await transaction.objectStore('training').getAll();
	const set = await transaction.objectStore('trainingPuzzle').getAll();
	const owners = toOwners(trainings);
	const grouped = groupBy(set, (row) => owners.get(row.trainingUuid));
	const store = transaction.objectStore('training') as unknown as NextStore<'training'>;

	for (const training of trainings) {
		const rows = grouped.get(training.uuid);

		if (undefined === rows) {
			continue;
		}

		const lichessIds = [...new Set(rows.map((row) => row.lichessId))].sort(compareText);

		await store.put(withUnsynced<TrainingRow>({ ...training, set: lichessIds }, rows));
	}
}

async function listOrders(transaction: VersionChange): Promise<Slots> {
	const cycles = await transaction.objectStore('cycle').getAll();
	const items = await transaction.objectStore('cycleItem').getAll();
	const owners = toOwners(cycles);
	const grouped = groupBy(items, (row) => owners.get(row.cycleUuid));
	const store = transaction.objectStore('cycle') as unknown as NextStore<'cycle'>;
	const slots = new Map<string, Slot>();

	for (const cycle of cycles) {
		const placed = [...(grouped.get(cycle.uuid) ?? [])].sort(byPosition);

		await store.put(toCycle(cycle, placed, slots));
	}

	return slots;
}

function toCycle(
	cycle: TrainingCycleRowV26,
	items: readonly CycleItemRowV26[],
	slots: Map<string, Slot>,
): TrainingCycleRow {
	const { expectedItems: _expected, ...kept } = cycle;
	const positions = new Map<string, number>();

	for (const item of items) {
		const position = positions.get(item.lichessId) ?? positions.size;

		positions.set(item.lichessId, position);
		remember(slots, item, { cycleUuid: cycle.uuid, position });
	}

	return withUnsynced<TrainingCycleRow>({ ...kept, order: [...positions.keys()] }, items);
}

function remember(slots: Map<string, Slot>, item: CycleItemRowV26, slot: Slot): void {
	slots.set(item.uuid, slot);

	if (undefined !== item.clientRef) {
		slots.set(item.clientRef, slot);
	}
}

async function placeAttempts(transaction: VersionChange, slots: Slots): Promise<void> {
	const store = transaction.objectStore('attempt') as unknown as NextStore<'attempt'>;
	const rows = (await store.getAll()) as unknown as AttemptRowV26[];
	const placed = new Map<string, AttemptRowV33[]>();
	const lost = new Set<string>();

	for (const row of rows) {
		if (undefined === row.cycleItemUuid) {
			continue;
		}

		const slot = slots.get(row.cycleItemUuid);

		if (undefined === slot) {
			if (await unplaceAttempt(store, row)) {
				lost.add(row.trainingUuid);
			}

			continue;
		}

		const { cycleItemUuid: _item, ...kept } = row;
		const moved: AttemptRowV33 = { ...kept, ...slot };

		await store.put(moved);
		collect(placed, toSlotId(slot), moved);
	}

	await dropRepeats(store, placed);
	await forgetCursors(transaction, lost);
}

async function unplaceAttempt(store: NextStore<'attempt'>, row: AttemptRowV26): Promise<boolean> {
	if (undefined !== row.syncedAt && undefined === row.pendingSince) {
		await store.delete(row.uuid);

		return true;
	}

	const { cycleItemUuid: _item, position: _position, pendingSince: _pending, ...kept } = row;

	await store.put({ ...kept, rejectedAt: new Date(), rejectedReason: UNPLACED_REASON });

	return false;
}

async function dropRepeats(
	store: NextStore<'attempt'>,
	placed: ReadonlyMap<string, AttemptRowV33[]>,
): Promise<void> {
	for (const attempts of placed.values()) {
		const [, ...repeats] = [...attempts].sort(byFirstPlay);

		for (const repeat of repeats) {
			await store.delete(repeat.uuid);
		}
	}
}

async function forgetCursors(
	transaction: VersionChange,
	trainings: ReadonlySet<string>,
): Promise<void> {
	const store = transaction.objectStore('attemptCursor');

	for (const trainingUuid of trainings) {
		await store.delete(trainingUuid);
	}
}

async function placeDrafts(transaction: VersionChange, slots: Slots): Promise<void> {
	const store = transaction.objectStore('attemptDraft') as unknown as NextStore<'attemptDraft'>;
	const rows = (await store.getAll()) as unknown as AttemptDraftRowV26[];

	for (const row of rows) {
		if (undefined === row.cycleItemUuid) {
			continue;
		}

		const slot = slots.get(row.cycleItemUuid);
		const { cycleItemUuid: _item, position: _position, ...kept } = row;

		await store.delete(row.slotId);

		if (undefined !== slot) {
			const moved: AttemptDraftRowV33 = { ...kept, ...slot, slotId: toSlotId(slot) };

			await store.put(moved);
		}
	}
}

async function dropCursors(transaction: VersionChange): Promise<void> {
	const store = transaction.objectStore('syncCursor');

	await store.delete('trainingPuzzle');
	await store.delete('cycleItem');
}

function toSlotId(slot: Slot): string {
	return `${slot.cycleUuid}/${slot.position.toString()}`;
}

function toOwners(rows: readonly Keyed[]): ReadonlyMap<string, string> {
	const owners = new Map<string, string>();

	for (const row of rows) {
		if (undefined !== row.clientRef) {
			owners.set(row.clientRef, row.uuid);
		}
	}

	for (const row of rows) {
		owners.set(row.uuid, row.uuid);
	}

	return owners;
}

function withUnsynced<T extends LocalRecord>(row: T, children: readonly LocalRecord[]): T {
	const unsynced = children.filter((child) => undefined === child.syncedAt);
	const isSettled = undefined === row.pendingSince && undefined === row.rejectedAt;

	if (undefined === row.syncedAt || !isSettled || 0 === unsynced.length) {
		return row;
	}

	const waiting = unsynced
		.map((child) => child.pendingSince)
		.filter((since): since is Date => undefined !== since)
		.sort((left, right) => left.getTime() - right.getTime());

	return { ...row, pendingSince: waiting[0] ?? row.updatedAt };
}

function groupBy<T>(rows: readonly T[], keyOf: (row: T) => string | undefined): Map<string, T[]> {
	const groups = new Map<string, T[]>();

	for (const row of rows) {
		const key = keyOf(row);

		if (undefined !== key) {
			collect(groups, key, row);
		}
	}

	return groups;
}

function collect<T>(groups: Map<string, T[]>, key: string, row: T): void {
	const group = groups.get(key);

	if (undefined === group) {
		groups.set(key, [row]);
	} else {
		group.push(row);
	}
}

function byPosition(left: CycleItemRowV26, right: CycleItemRowV26): number {
	return firstDifference(
		left.position - right.position,
		left.createdAt.getTime() - right.createdAt.getTime(),
	);
}

function byFirstPlay(left: AttemptRowV33, right: AttemptRowV33): number {
	return firstDifference(
		left.createdAt.getTime() - right.createdAt.getTime(),
		right.updatedAt.getTime() - left.updatedAt.getTime(),
		(right.syncedAt?.getTime() ?? 0) - (left.syncedAt?.getTime() ?? 0),
		compareText(left.uuid, right.uuid),
	);
}

function firstDifference(...differences: number[]): number {
	return differences.find((difference) => 0 !== difference) ?? 0;
}

function compareText(left: string, right: string): number {
	if (left === right) {
		return 0;
	}

	return left < right ? -1 : 1;
}
