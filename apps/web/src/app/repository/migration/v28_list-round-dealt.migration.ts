import { IDBPObjectStore, IDBPTransaction, StoreNames } from 'idb';

import { AppSchemaV27, AppSchemaV28 } from '@app/repository/definition/app-schema.interface';
import { AttemptDraftRowV33 } from '@app/repository/definition/attempt-draft-schema.interface';
import { AttemptRowV33 } from '@app/repository/definition/attempt-schema.interface';
import { LocalRecord } from '@app/repository/definition/local-record.interface';
import { Migration } from '@app/repository/definition/migration.interface';
import {
	CalibrationPuzzleRowV27,
	CalibrationRoundRow,
	CalibrationRoundRowV27,
} from '@app/repository/definition/training-schema.interface';

type VersionChange = IDBPTransaction<AppSchemaV27, StoreNames<AppSchemaV27>[], 'versionchange'>;

type NextStore<K extends StoreNames<AppSchemaV28>> = IDBPObjectStore<
	AppSchemaV28,
	StoreNames<AppSchemaV28>[],
	K,
	'versionchange'
>;

type RoundStore = NextStore<'calibrationRound'>;

interface Keyed extends LocalRecord {
	readonly uuid: string;
}

interface Dealt {
	readonly roundUuid: string;
	readonly lichessIds: readonly string[];
}

interface Slot {
	readonly roundUuid: string;
	readonly position: number;
}

type Rounds = ReadonlyMap<string, Dealt>;

const UNPLACED_REASON = 'its round slot is not on this device';

export const listRoundDealtMigration: Migration<AppSchemaV27> = {
	version: 28,
	kind: 'data',
	description: 'list what each calibration round dealt, and place its attempts by position',
	apply: async ({ database, transaction }) => {
		const rounds = await listDealt(transaction);

		await placeAttempts(transaction, rounds);
		await placeDrafts(transaction, rounds);
		await transaction.objectStore('syncCursor').delete('calibrationPuzzle');

		const attempt = transaction.objectStore('attempt');

		attempt.deleteIndex('roundUuid-puzzleUuid');
		(attempt as unknown as NextStore<'attempt'>).createIndex('roundUuid-position', [
			'roundUuid',
			'position',
		]);

		database.deleteObjectStore('calibrationPuzzle');
	},
};

async function listDealt(transaction: VersionChange): Promise<Rounds> {
	const rounds = await transaction.objectStore('calibrationRound').getAll();
	const dealt = await transaction.objectStore('calibrationPuzzle').getAll();
	const owners = toOwners(rounds);
	const grouped = groupBy(dealt, (row) => owners.get(row.roundUuid));
	const store = transaction.objectStore('calibrationRound') as unknown as RoundStore;
	const listed = new Map<string, Dealt>();

	for (const round of rounds) {
		const rows = [...(grouped.get(round.uuid) ?? [])].sort(byPosition);
		const lichessIds = [...new Set(rows.map((row) => row.lichessId))];

		await store.put(toRound(round, lichessIds, rows));
		remember(listed, round, { roundUuid: round.uuid, lichessIds });
	}

	return listed;
}

function toRound(
	round: CalibrationRoundRowV27,
	lichessIds: readonly string[],
	rows: readonly CalibrationPuzzleRowV27[],
): CalibrationRoundRow {
	return withUnsynced<CalibrationRoundRow>({ ...round, dealt: lichessIds }, rows);
}

function remember(listed: Map<string, Dealt>, round: Keyed, dealt: Dealt): void {
	listed.set(round.uuid, dealt);

	if (undefined !== round.clientRef) {
		listed.set(round.clientRef, dealt);
	}
}

function toSlot(rounds: Rounds, roundUuid: string, lichessId: string): Slot | undefined {
	const dealt = rounds.get(roundUuid);
	const position = dealt?.lichessIds.indexOf(lichessId) ?? -1;

	return undefined === dealt || 0 > position ? undefined : { roundUuid: dealt.roundUuid, position };
}

async function placeAttempts(transaction: VersionChange, rounds: Rounds): Promise<void> {
	const store = transaction.objectStore('attempt') as unknown as NextStore<'attempt'>;
	const rows = await store.getAll();
	const placed = new Map<string, AttemptRowV33[]>();
	const lost = new Set<string>();

	for (const row of rows) {
		if (undefined === row.roundUuid) {
			continue;
		}

		const slot = toSlot(rounds, row.roundUuid, row.lichessId);

		if (undefined === slot) {
			if (await unplaceAttempt(store, row)) {
				lost.add(row.trainingUuid);
			}

			continue;
		}

		const moved: AttemptRowV33 = { ...row, ...slot };

		await store.put(moved);
		collect(placed, toSlotId(slot), moved);
	}

	await dropRepeats(store, placed);
	await forgetCursors(transaction, lost);
}

async function unplaceAttempt(store: NextStore<'attempt'>, row: AttemptRowV33): Promise<boolean> {
	if (undefined !== row.syncedAt && undefined === row.pendingSince) {
		await store.delete(row.uuid);

		return true;
	}

	const { pendingSince: _pending, ...kept } = row;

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

async function placeDrafts(transaction: VersionChange, rounds: Rounds): Promise<void> {
	const store = transaction.objectStore('attemptDraft') as unknown as NextStore<'attemptDraft'>;
	const rows = await store.getAll();

	for (const row of rows) {
		if (undefined === row.roundUuid) {
			continue;
		}

		const slot = toSlot(rounds, row.roundUuid, row.lichessId);

		await store.delete(row.slotId);

		if (undefined !== slot) {
			const moved: AttemptDraftRowV33 = { ...row, ...slot, slotId: toSlotId(slot) };

			await store.put(moved);
		}
	}
}

function toSlotId(slot: Slot): string {
	return `${slot.roundUuid}/${slot.position.toString()}`;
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

function byPosition(left: CalibrationPuzzleRowV27, right: CalibrationPuzzleRowV27): number {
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
