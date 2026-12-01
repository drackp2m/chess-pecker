import { TestBed } from '@angular/core/testing';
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

import { AppSchemaV26 } from '@app/repository/definition/app-schema.interface';
import { AttemptDraftRowV26 } from '@app/repository/definition/attempt-draft-schema.interface';
import { AttemptRowV26 } from '@app/repository/definition/attempt-schema.interface';
import { SyncCursorKey } from '@app/repository/definition/sync-cursor-schema.interface';
import {
	CycleItemRowV26,
	TrainingCycleRowV26,
	TrainingPuzzleRowV26,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import { Repository } from '@app/util/repository';

const TRAINING = 'training-1';

const CYCLE = 'cycle-1';

const CREATED = new Date('2026-08-01T09:00:00.000Z');

const UPDATED = new Date('2026-08-18T09:00:00.000Z');

const LATER = new Date('2026-08-18T10:00:00.000Z');

const SYNCED = new Date('2026-08-18T09:30:00.000Z');

const WAITING = new Date('2026-08-18T09:45:00.000Z');

interface OldTree {
	readonly trainings?: readonly TrainingRow[];
	readonly set?: readonly TrainingPuzzleRowV26[];
	readonly cycles?: readonly TrainingCycleRowV26[];
	readonly items?: readonly CycleItemRowV26[];
	readonly attempts?: readonly AttemptRowV26[];
	readonly drafts?: readonly AttemptDraftRowV26[];
	readonly cursors?: readonly string[];
}

function uploaded<T extends object>(row: T): T {
	return { ...row, syncedAt: SYNCED };
}

function waiting<T extends { readonly uuid: string }>(row: T): T {
	return { ...row, clientRef: row.uuid, pendingSince: WAITING };
}

function training(over: Partial<TrainingRow> = {}): TrainingRow {
	return { uuid: TRAINING, status: 'running', createdAt: CREATED, updatedAt: UPDATED, ...over };
}

function exercise(lichessId: string, trainingUuid = TRAINING): TrainingPuzzleRowV26 {
	return {
		uuid: `set-${lichessId}`,
		trainingUuid,
		lichessId,
		rating: 1500,
		createdAt: CREATED,
		updatedAt: UPDATED,
	};
}

function cycle(over: Partial<TrainingCycleRowV26> = {}): TrainingCycleRowV26 {
	return {
		uuid: CYCLE,
		trainingUuid: TRAINING,
		index: 1,
		status: 'running',
		expectedItems: 3,
		createdAt: CREATED,
		updatedAt: UPDATED,
		...over,
	};
}

function item(lichessId: string, position: number, cycleUuid = CYCLE): CycleItemRowV26 {
	return {
		uuid: `item-${lichessId}`,
		cycleUuid,
		trainingPuzzleUuid: `set-${lichessId}`,
		lichessId,
		position,
		createdAt: CREATED,
		updatedAt: UPDATED,
	};
}

function attempt(uuid: string, over: Partial<AttemptRowV26> = {}): AttemptRowV26 {
	return {
		uuid,
		trainingUuid: TRAINING,
		kind: 'cycle',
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

function draft(slotId: string, over: Partial<AttemptDraftRowV26> = {}): AttemptDraftRowV26 {
	return {
		slotId,
		uuid: `draft-${slotId}`,
		trainingUuid: TRAINING,
		kind: 'cycle',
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

async function openAtV26(): Promise<IDBPDatabase<AppSchemaV26>> {
	return openDB<AppSchemaV26>('chess-pecker', 26, {
		upgrade: (database, oldVersion, newVersion, transaction) => {
			void Repository.applyMigrations(database, oldVersion, newVersion, transaction);
		},
	});
}

async function seedV26(tree: OldTree): Promise<void> {
	const database = await openAtV26();

	await Promise.all([
		...(tree.trainings ?? []).map((row) => database.put('training', row)),
		...(tree.set ?? []).map((row) => database.put('trainingPuzzle', row)),
		...(tree.cycles ?? []).map((row) => database.put('cycle', row)),
		...(tree.items ?? []).map((row) => database.put('cycleItem', row)),
		...(tree.attempts ?? []).map((row) => database.put('attempt', row)),
		...(tree.drafts ?? []).map((row) => database.put('attemptDraft', row)),
		...(tree.cursors ?? []).map((trainingUuid) =>
			database.put('attemptCursor', { trainingUuid, cursor: 'last', updatedAt: SYNCED }),
		),
		...['trainingPuzzle', 'cycleItem', 'cycle'].map((key) =>
			database.put('syncCursor', {
				key: key as SyncCursorKey,
				cursor: 'stamp',
				updatedAt: SYNCED,
			}),
		),
	]);

	database.close();
}

async function migrate(tree: OldTree): Promise<LocalDataRepository> {
	installIndexedDb();
	TestBed.resetTestingModule();
	TestBed.configureTestingModule({});

	await seedV26(tree);

	return TestBed.inject(LocalDataRepository);
}

describe('v27, the set and each cycle order as lists', () => {
	describe('the set', () => {
		it('becomes a list on the training, once per exercise', async () => {
			const repository = await migrate({
				trainings: [uploaded(training())],
				set: [
					uploaded(exercise('CCC33')),
					uploaded(exercise('AAA11')),
					uploaded(exercise('BBB22')),
					uploaded({ ...exercise('AAA11'), uuid: 'set-AAA11-again' }),
				],
			});

			const migrated = await repository.find('training', TRAINING);

			expect(migrated?.set).toEqual(['AAA11', 'BBB22', 'CCC33']);
			expect(migrated?.pendingSince).toBeUndefined();
		});

		it('gathers the exercises that still name the training by its first uuid', async () => {
			const repository = await migrate({
				trainings: [uploaded({ ...training({ uuid: 'server-training' }), clientRef: TRAINING })],
				set: [
					uploaded(exercise('AAA11', TRAINING)),
					uploaded(exercise('BBB22', 'server-training')),
				],
			});

			await expect(repository.find('training', 'server-training')).resolves.toMatchObject({
				set: ['AAA11', 'BBB22'],
			});
		});

		it('leaves the training waiting to go up when part of its set never did', async () => {
			const repository = await migrate({
				trainings: [uploaded(training())],
				set: [uploaded(exercise('AAA11')), waiting(exercise('BBB22'))],
			});

			await expect(repository.find('training', TRAINING)).resolves.toMatchObject({
				set: ['AAA11', 'BBB22'],
				updatedAt: UPDATED,
				pendingSince: WAITING,
			});
		});

		it('leaves alone a training never uploaded, already waiting with its set', async () => {
			const repository = await migrate({
				trainings: [waiting(training())],
				set: [waiting(exercise('AAA11'))],
			});

			await expect(repository.find('training', TRAINING)).resolves.toMatchObject({
				set: ['AAA11'],
				pendingSince: WAITING,
			});
		});

		it('gives no set to a training that had none', async () => {
			const repository = await migrate({
				trainings: [uploaded(training({ status: 'planning' }))],
			});

			await expect(repository.find('training', TRAINING)).resolves.not.toHaveProperty('set');
		});
	});

	describe('the order of a cycle', () => {
		it('becomes a list on the cycle, by position, with the gaps closed', async () => {
			const repository = await migrate({
				cycles: [uploaded(cycle())],
				items: [uploaded(item('CCC33', 7)), uploaded(item('AAA11', 2)), uploaded(item('BBB22', 4))],
			});

			const migrated = await repository.find('cycle', CYCLE);

			expect(migrated?.order).toEqual(['AAA11', 'BBB22', 'CCC33']);
			expect(migrated).not.toHaveProperty('expectedItems');
			expect(migrated?.pendingSince).toBeUndefined();
		});

		it('keeps an exercise the cycle repeated only once, in its first place', async () => {
			const repository = await migrate({
				cycles: [uploaded(cycle())],
				items: [
					uploaded(item('AAA11', 0)),
					uploaded({ ...item('BBB22', 1) }),
					uploaded({ ...item('AAA11', 2), uuid: 'item-AAA11-again' }),
				],
			});

			await expect(repository.find('cycle', CYCLE)).resolves.toMatchObject({
				order: ['AAA11', 'BBB22'],
			});
		});

		it('leaves the cycle waiting to go up when part of its order never did', async () => {
			const repository = await migrate({
				cycles: [uploaded(cycle())],
				items: [uploaded(item('AAA11', 0)), waiting(item('BBB22', 1))],
			});

			await expect(repository.find('cycle', CYCLE)).resolves.toMatchObject({
				order: ['AAA11', 'BBB22'],
				pendingSince: WAITING,
			});
		});

		it('gives an empty order to a cycle without a single slot here', async () => {
			const repository = await migrate({ cycles: [uploaded(cycle())] });

			await expect(repository.find('cycle', CYCLE)).resolves.toMatchObject({ order: [] });
		});
	});

	describe('an attempt of a cycle', () => {
		const slots = [uploaded(item('AAA11', 3)), uploaded(item('BBB22', 8))];

		it('names its cycle and its position in the order instead of its slot', async () => {
			const repository = await migrate({
				cycles: [uploaded(cycle())],
				items: slots,
				attempts: [uploaded(attempt('attempt-1', { cycleItemUuid: 'item-BBB22', position: 8 }))],
			});

			const migrated = await repository.find('attempt', 'attempt-1');

			expect(migrated).toMatchObject({ cycleUuid: CYCLE, position: 1, syncedAt: SYNCED });
			expect(migrated).not.toHaveProperty('cycleItemUuid');
		});

		it('finds its slot by the uuid the slot was born with', async () => {
			const repository = await migrate({
				cycles: [uploaded(cycle())],
				items: [uploaded({ ...item('AAA11', 0), uuid: 'server-item', clientRef: 'item-AAA11' })],
				attempts: [waiting(attempt('attempt-1', { cycleItemUuid: 'item-AAA11' }))],
			});

			await expect(repository.find('attempt', 'attempt-1')).resolves.toMatchObject({
				cycleUuid: CYCLE,
				position: 0,
				pendingSince: WAITING,
			});
		});

		it('is found again by its cycle and its position', async () => {
			const repository = await migrate({
				cycles: [uploaded(cycle())],
				items: slots,
				attempts: [uploaded(attempt('attempt-1', { cycleItemUuid: 'item-AAA11' }))],
			});

			await expect(
				repository.findBy('attempt', 'cycleUuid-position', [CYCLE, 0]),
			).resolves.toMatchObject({ uuid: 'attempt-1' });
		});

		it('keeps one attempt per position: the first play, in its last version', async () => {
			const repository = await migrate({
				cycles: [uploaded(cycle())],
				items: slots,
				attempts: [
					uploaded(attempt('later-play', { cycleItemUuid: 'item-AAA11', createdAt: UPDATED })),
					uploaded(attempt('first-version', { cycleItemUuid: 'item-AAA11' })),
					uploaded(attempt('last-version', { cycleItemUuid: 'item-AAA11', updatedAt: LATER })),
				],
			});

			const kept = await repository.listBy('attempt', 'cycleUuid-position', [CYCLE, 0]);

			expect(kept.map((row) => row.uuid)).toEqual(['last-version']);
		});

		it('drops one already up whose slot is not here, to bring it down again', async () => {
			const repository = await migrate({
				trainings: [uploaded(training())],
				attempts: [uploaded(attempt('attempt-1', { cycleItemUuid: 'nowhere' }))],
				cursors: [TRAINING, 'training-2'],
			});

			await expect(repository.find('attempt', 'attempt-1')).resolves.toBeUndefined();
			await expect(repository.find('attemptCursor', TRAINING)).resolves.toBeUndefined();
			await expect(repository.find('attemptCursor', 'training-2')).resolves.toBeDefined();
		});

		it('keeps as refused one never uploaded whose slot is not here', async () => {
			const repository = await migrate({
				trainings: [uploaded(training())],
				attempts: [waiting(attempt('attempt-1', { cycleItemUuid: 'nowhere' }))],
				cursors: [TRAINING],
			});

			const refused = await repository.find('attempt', 'attempt-1');

			expect(refused).toMatchObject({ rejectedReason: 'its cycle slot is not on this device' });
			expect(refused?.rejectedAt).toBeInstanceOf(Date);
			expect(refused?.pendingSince).toBeUndefined();
			await expect(repository.find('attemptCursor', TRAINING)).resolves.toBeDefined();
		});

		it('leaves a calibration attempt where it was', async () => {
			const calibration = uploaded(
				attempt('attempt-1', { kind: 'calibration', roundUuid: 'round-1' }),
			);
			const repository = await migrate({ attempts: [calibration] });

			await expect(repository.find('attempt', 'attempt-1')).resolves.toEqual(calibration);
		});
	});

	describe('a draft', () => {
		it('moves to the slot of its cycle and its position', async () => {
			const repository = await migrate({
				cycles: [uploaded(cycle())],
				items: [uploaded(item('AAA11', 5))],
				drafts: [draft('item-AAA11', { cycleItemUuid: 'item-AAA11', position: 5 })],
			});

			await expect(repository.find('attemptDraft', 'item-AAA11')).resolves.toBeUndefined();
			await expect(repository.find('attemptDraft', `${CYCLE}/0`)).resolves.toMatchObject({
				cycleUuid: CYCLE,
				position: 0,
				uuid: 'draft-item-AAA11',
			});
		});

		it('is dropped when its slot is not here', async () => {
			const repository = await migrate({
				drafts: [draft('nowhere', { cycleItemUuid: 'nowhere' })],
			});

			await expect(repository.count('attemptDraft')).resolves.toBe(0);
		});

		it('stays where it was in a calibration round', async () => {
			const kept = draft(`${TRAINING}/round-1/puzzle-1`, {
				kind: 'calibration',
				roundUuid: 'round-1',
			});
			const repository = await migrate({ drafts: [kept] });

			await expect(repository.list('attemptDraft')).resolves.toEqual([kept]);
		});
	});

	it('forgets how far the two tables that are gone came down, and nothing else', async () => {
		const repository = await migrate({});

		const cursors = await repository.list('syncCursor');

		expect(cursors.map((cursor) => cursor.key)).toEqual(['cycle']);
	});

	it('drops the stores of the set and the cycle slots', async () => {
		const repository = await migrate({});

		await repository.list('training');

		const database = await openDB('chess-pecker');

		expect(database.objectStoreNames.contains('trainingPuzzle')).toBe(false);
		expect(database.objectStoreNames.contains('cycleItem')).toBe(false);

		database.close();
	});
});
