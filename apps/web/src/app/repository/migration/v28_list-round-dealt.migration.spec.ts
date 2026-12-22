import {
	IDBCursor,
	IDBDatabase,
	IDBFactory,
	IDBIndex,
	IDBKeyRange,
	IDBObjectStore,
	IDBRequest,
	IDBTransaction,
} from 'fake-indexeddb';
import { IDBPDatabase, openDB } from 'idb';
import { describe, expect, it } from 'vitest';

import { AppSchemaV27, AppSchemaV28 } from '@app/repository/definition/app-schema.interface';
import { AttemptDraftRowV33 } from '@app/repository/definition/attempt-draft-schema.interface';
import { AttemptRowV33 } from '@app/repository/definition/attempt-schema.interface';
import { SyncCursorKey } from '@app/repository/definition/sync-cursor-schema.interface';
import {
	CalibrationPuzzleRowV27,
	CalibrationRoundRowV27,
} from '@app/repository/definition/training-schema.interface';
import { Repository } from '@app/util/repository';

const TRAINING = 'training-1';

const ROUND = 'round-1';

const CREATED = new Date('2026-08-01T09:00:00.000Z');

const UPDATED = new Date('2026-08-18T09:00:00.000Z');

const LATER = new Date('2026-08-18T10:00:00.000Z');

const SYNCED = new Date('2026-08-18T09:30:00.000Z');

const WAITING = new Date('2026-08-18T09:45:00.000Z');

interface OldTree {
	readonly rounds?: readonly CalibrationRoundRowV27[];
	readonly dealt?: readonly CalibrationPuzzleRowV27[];
	readonly attempts?: readonly AttemptRowV33[];
	readonly drafts?: readonly AttemptDraftRowV33[];
	readonly cursors?: readonly string[];
}

function uploaded<T extends object>(row: T): T {
	return { ...row, syncedAt: SYNCED };
}

function waiting<T extends { readonly uuid: string }>(row: T): T {
	return { ...row, clientRef: row.uuid, pendingSince: WAITING };
}

function round(over: Partial<CalibrationRoundRowV27> = {}): CalibrationRoundRowV27 {
	return {
		uuid: ROUND,
		trainingUuid: TRAINING,
		index: 1,
		kind: 'refine',
		rating: 1500,
		outcome: 'pending',
		createdAt: CREATED,
		updatedAt: UPDATED,
		...over,
	};
}

function dealt(lichessId: string, position: number, roundUuid = ROUND): CalibrationPuzzleRowV27 {
	return {
		uuid: `dealt-${lichessId}`,
		roundUuid,
		lichessId,
		position,
		createdAt: CREATED,
		updatedAt: UPDATED,
	};
}

function attempt(uuid: string, over: Partial<AttemptRowV33> = {}): AttemptRowV33 {
	return {
		uuid,
		trainingUuid: TRAINING,
		kind: 'calibration',
		roundUuid: ROUND,
		puzzleUuid: 'puzzle-1',
		lichessId: 'BBB22',
		durationMs: 4000,
		record: ['e2e4'],
		freePlayRuns: [],
		solved: true,
		closure: 'found',
		hintUsed: false,
		mistakeCount: 0,
		createdAt: CREATED,
		updatedAt: UPDATED,
		...over,
	};
}

function draft(slotId: string, over: Partial<AttemptDraftRowV33> = {}): AttemptDraftRowV33 {
	return {
		slotId,
		uuid: `draft-${slotId}`,
		trainingUuid: TRAINING,
		kind: 'calibration',
		roundUuid: ROUND,
		puzzleUuid: 'puzzle-1',
		lichessId: 'BBB22',
		durationMs: 1200,
		record: [],
		freePlayRuns: [],
		hintUsed: false,
		mistakeCount: 0,
		createdAt: CREATED,
		updatedAt: UPDATED,
		...over,
	};
}

function installIndexedDb(): void {
	Object.assign(globalThis, {
		indexedDB: new IDBFactory(),
		IDBCursor,
		IDBDatabase,
		IDBIndex,
		IDBKeyRange,
		IDBObjectStore,
		IDBRequest,
		IDBTransaction,
	});
}

async function seedV27(tree: OldTree): Promise<void> {
	const database = await openDB<AppSchemaV27>('chess-pecker', 27, {
		upgrade: (opened, oldVersion, newVersion, transaction) => {
			void Repository.applyMigrations(opened, oldVersion, newVersion, transaction);
		},
	});

	await Promise.all([
		...(tree.rounds ?? []).map((row) => database.put('calibrationRound', row)),
		...(tree.dealt ?? []).map((row) => database.put('calibrationPuzzle', row)),
		...(tree.attempts ?? []).map((row) => database.put('attempt', row)),
		...(tree.drafts ?? []).map((row) => database.put('attemptDraft', row)),
		...(tree.cursors ?? []).map((trainingUuid) =>
			database.put('attemptCursor', { trainingUuid, cursor: 'last', updatedAt: SYNCED }),
		),
		...['calibrationPuzzle', 'calibrationRound'].map((key) =>
			database.put('syncCursor', {
				key: key as SyncCursorKey,
				cursor: 'stamp',
				updatedAt: SYNCED,
			}),
		),
	]);

	database.close();
}

async function migrate(tree: OldTree): Promise<IDBPDatabase<AppSchemaV28>> {
	installIndexedDb();

	await seedV27(tree);

	return openDB<AppSchemaV28>('chess-pecker', 28, {
		upgrade: (database, oldVersion, newVersion, transaction) => {
			void Repository.applyMigrations(database, oldVersion, newVersion, transaction);
		},
	});
}

describe('v28, what each calibration round dealt as a list', () => {
	describe('what a round dealt', () => {
		it('becomes a list on the round, by position, with the gaps closed', async () => {
			const database = await migrate({
				rounds: [uploaded(round())],
				dealt: [
					uploaded(dealt('CCC33', 7)),
					uploaded(dealt('AAA11', 2)),
					uploaded(dealt('BBB22', 4)),
				],
			});

			const migrated = await database.get('calibrationRound', ROUND);

			expect(migrated?.dealt).toEqual(['AAA11', 'BBB22', 'CCC33']);
			expect(migrated?.pendingSince).toBeUndefined();
		});

		it('keeps an exercise the round dealt twice only once, in its first place', async () => {
			const database = await migrate({
				rounds: [uploaded(round())],
				dealt: [
					uploaded(dealt('AAA11', 0)),
					uploaded(dealt('BBB22', 1)),
					uploaded({ ...dealt('AAA11', 2), uuid: 'dealt-AAA11-again' }),
				],
			});

			await expect(database.get('calibrationRound', ROUND)).resolves.toMatchObject({
				dealt: ['AAA11', 'BBB22'],
			});
		});

		it('gathers what still names the round by its first uuid', async () => {
			const database = await migrate({
				rounds: [uploaded(round({ uuid: 'server-round', clientRef: ROUND }))],
				dealt: [uploaded(dealt('AAA11', 0)), uploaded(dealt('BBB22', 1, 'server-round'))],
			});

			await expect(database.get('calibrationRound', 'server-round')).resolves.toMatchObject({
				dealt: ['AAA11', 'BBB22'],
			});
		});

		it('leaves the round waiting to go up when part of what it dealt never did', async () => {
			const database = await migrate({
				rounds: [uploaded(round())],
				dealt: [uploaded(dealt('AAA11', 0)), waiting(dealt('BBB22', 1))],
			});

			await expect(database.get('calibrationRound', ROUND)).resolves.toMatchObject({
				dealt: ['AAA11', 'BBB22'],
				updatedAt: UPDATED,
				pendingSince: WAITING,
			});
		});

		it('leaves alone a round never uploaded, already waiting with what it dealt', async () => {
			const database = await migrate({
				rounds: [waiting(round())],
				dealt: [waiting(dealt('AAA11', 0))],
			});

			await expect(database.get('calibrationRound', ROUND)).resolves.toMatchObject({
				dealt: ['AAA11'],
				pendingSince: WAITING,
			});
		});

		it('gives an empty list to a round that dealt nothing here', async () => {
			const database = await migrate({ rounds: [uploaded(round())] });

			await expect(database.get('calibrationRound', ROUND)).resolves.toMatchObject({ dealt: [] });
		});
	});

	describe('an attempt of a round', () => {
		const deal = [uploaded(dealt('AAA11', 3)), uploaded(dealt('BBB22', 8))];

		it('names its position in what the round dealt', async () => {
			const database = await migrate({
				rounds: [uploaded(round())],
				dealt: deal,
				attempts: [uploaded(attempt('attempt-1'))],
			});

			await expect(database.get('attempt', 'attempt-1')).resolves.toMatchObject({
				roundUuid: ROUND,
				position: 1,
				syncedAt: SYNCED,
			});
		});

		it('finds its round by the uuid the round was born with', async () => {
			const database = await migrate({
				rounds: [uploaded(round({ uuid: 'server-round', clientRef: ROUND }))],
				dealt: [uploaded(dealt('BBB22', 0, 'server-round'))],
				attempts: [waiting(attempt('attempt-1'))],
			});

			await expect(database.get('attempt', 'attempt-1')).resolves.toMatchObject({
				roundUuid: 'server-round',
				position: 0,
				pendingSince: WAITING,
			});
		});

		it('is found again by its round and its position', async () => {
			const database = await migrate({
				rounds: [uploaded(round())],
				dealt: deal,
				attempts: [uploaded(attempt('attempt-1', { lichessId: 'AAA11' }))],
			});

			await expect(
				database.getFromIndex('attempt', 'roundUuid-position', [ROUND, 0]),
			).resolves.toMatchObject({ uuid: 'attempt-1' });
		});

		it('keeps one attempt per position: the first play, in its last version', async () => {
			const database = await migrate({
				rounds: [uploaded(round())],
				dealt: deal,
				attempts: [
					uploaded(attempt('later-play', { createdAt: UPDATED })),
					uploaded(attempt('first-version')),
					uploaded(attempt('last-version', { updatedAt: LATER })),
				],
			});

			const kept = await database.getAllFromIndex('attempt', 'roundUuid-position', [ROUND, 1]);

			expect(kept.map((row) => row.uuid)).toEqual(['last-version']);
		});

		it('drops one already up whose exercise the round did not deal here', async () => {
			const database = await migrate({
				rounds: [uploaded(round())],
				dealt: [uploaded(dealt('AAA11', 0))],
				attempts: [uploaded(attempt('attempt-1'))],
				cursors: [TRAINING, 'training-2'],
			});

			await expect(database.get('attempt', 'attempt-1')).resolves.toBeUndefined();
			await expect(database.get('attemptCursor', TRAINING)).resolves.toBeUndefined();
			await expect(database.get('attemptCursor', 'training-2')).resolves.toBeDefined();
		});

		it('keeps as refused one never uploaded whose round is not here', async () => {
			const database = await migrate({
				attempts: [waiting(attempt('attempt-1'))],
				cursors: [TRAINING],
			});

			const refused = await database.get('attempt', 'attempt-1');

			expect(refused).toMatchObject({ rejectedReason: 'its round slot is not on this device' });
			expect(refused?.rejectedAt).toBeInstanceOf(Date);
			expect(refused?.pendingSince).toBeUndefined();
			await expect(database.get('attemptCursor', TRAINING)).resolves.toBeDefined();
		});

		it('leaves a cycle attempt where it was', async () => {
			const { roundUuid: _round, ...base } = attempt('attempt-1');
			const cycleAttempt = uploaded<AttemptRowV33>({
				...base,
				kind: 'cycle',
				cycleUuid: 'cycle-1',
				position: 4,
			});
			const database = await migrate({ attempts: [cycleAttempt] });

			await expect(database.get('attempt', 'attempt-1')).resolves.toEqual(cycleAttempt);
		});
	});

	describe('a draft', () => {
		it('moves to the slot of its round and its position', async () => {
			const old = `${TRAINING}/${ROUND}/puzzle-1`;
			const database = await migrate({
				rounds: [uploaded(round())],
				dealt: [uploaded(dealt('AAA11', 0)), uploaded(dealt('BBB22', 1))],
				drafts: [draft(old)],
			});

			await expect(database.get('attemptDraft', old)).resolves.toBeUndefined();
			await expect(database.get('attemptDraft', `${ROUND}/1`)).resolves.toMatchObject({
				roundUuid: ROUND,
				position: 1,
				uuid: `draft-${old}`,
			});
		});

		it('is dropped when its round is not here', async () => {
			const database = await migrate({ drafts: [draft(`${TRAINING}/nowhere/puzzle-1`)] });

			await expect(database.count('attemptDraft')).resolves.toBe(0);
		});

		it('stays where it was in a cycle', async () => {
			const { roundUuid: _round, ...kept } = draft('cycle-1/0', {
				kind: 'cycle',
				cycleUuid: 'cycle-1',
				position: 0,
			});
			const database = await migrate({ drafts: [kept] });

			await expect(database.getAll('attemptDraft')).resolves.toEqual([kept]);
		});
	});

	it('forgets how far the table that is gone came down, and nothing else', async () => {
		const database = await migrate({});

		const cursors = await database.getAll('syncCursor');

		expect(cursors.map((cursor) => cursor.key)).toEqual(['calibrationRound']);
	});

	it('drops the store of what the rounds dealt', async () => {
		(await migrate({})).close();

		const database = await openDB('chess-pecker');

		expect(database.objectStoreNames.contains('calibrationPuzzle')).toBe(false);

		database.close();
	});
});
