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

import { PuzzleExploration } from '@app/definition/puzzle.type';
import { AppSchema, AppSchemaV33 } from '@app/repository/definition/app-schema.interface';
import { AttemptDraftRowV33 } from '@app/repository/definition/attempt-draft-schema.interface';
import { AttemptRowV33 } from '@app/repository/definition/attempt-schema.interface';
import { Repository } from '@app/util/repository';

const CREATED = new Date('2026-12-01T09:00:00.000Z');

const UPDATED = new Date('2026-12-02T18:00:00.000Z');

const SYNCED = new Date('2026-12-02T18:30:00.000Z');

const WAITING = new Date('2026-12-02T19:00:00.000Z');

const RUNS: readonly PuzzleExploration[] = [{ at: 1, events: ['c7c5', -1] }];

interface OldTree {
	readonly attempts?: readonly AttemptRowV33[];
	readonly drafts?: readonly AttemptDraftRowV33[];
}

function attempt(uuid: string, over: Partial<AttemptRowV33> = {}): AttemptRowV33 {
	return {
		uuid,
		trainingUuid: 'training-1',
		kind: 'cycle',
		puzzleUuid: 'puzzle-1',
		lichessId: 'AAA11',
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
		trainingUuid: 'training-1',
		kind: 'cycle',
		puzzleUuid: 'puzzle-1',
		lichessId: 'AAA11',
		durationMs: 1200,
		record: ['e2e4'],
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

async function seedV33(tree: OldTree): Promise<void> {
	const database = await openDB<AppSchemaV33>('chess-pecker', 33, {
		upgrade: (opened, oldVersion, newVersion, transaction) => {
			void Repository.applyMigrations(opened, oldVersion, newVersion, transaction);
		},
	});

	await Promise.all([
		...(tree.attempts ?? []).map((row) => database.put('attempt', row)),
		...(tree.drafts ?? []).map((row) => database.put('attemptDraft', row)),
	]);

	database.close();
}

async function migrate(tree: OldTree): Promise<IDBPDatabase<AppSchema>> {
	installIndexedDb();

	await seedV33(tree);

	return openDB<AppSchema>('chess-pecker', 34, {
		upgrade: (opened, oldVersion, newVersion, transaction) => {
			void Repository.applyMigrations(opened, oldVersion, newVersion, transaction);
		},
	});
}

describe('v34, attempts under the names of the games', () => {
	it('drops the indexes by position', async () => {
		const database = await migrate({});
		const { indexNames } = database.transaction('attempt').store;

		expect([...indexNames]).not.toContain('cycleUuid-position');
		expect([...indexNames]).not.toContain('roundUuid-position');
	});

	it('names the explorations and the ordinal, and leaves the rest of the row alone', async () => {
		const row = attempt('attempt-1', {
			cycleUuid: 'cycle-1',
			position: 2,
			freePlayRuns: RUNS,
			clientRef: 'attempt-1',
			syncedAt: SYNCED,
			pendingSince: WAITING,
		});
		const { freePlayRuns: _runs, position: _position, ...kept } = row;
		const database = await migrate({ attempts: [row] });

		await expect(database.get('attempt', 'attempt-1')).resolves.toStrictEqual({
			...kept,
			ordinal: 2,
			explorations: RUNS,
		});
	});

	it('renames an empty list too', async () => {
		const database = await migrate({ attempts: [attempt('attempt-1', { position: 0 })] });
		const migrated = await database.get('attempt', 'attempt-1');

		expect(migrated).toMatchObject({ ordinal: 0, explorations: [] });
		expect(migrated).not.toHaveProperty('freePlayRuns');
	});

	it('gives no ordinal to an attempt that had no position', async () => {
		const database = await migrate({ attempts: [attempt('attempt-1')] });

		expect(await database.get('attempt', 'attempt-1')).not.toHaveProperty('ordinal');
	});

	it('renames the drafts as the attempts', async () => {
		const row = draft('cycle-1/3', { cycleUuid: 'cycle-1', position: 3, freePlayRuns: RUNS });
		const { freePlayRuns: _runs, position: _position, ...kept } = row;
		const database = await migrate({ drafts: [row] });

		await expect(database.get('attemptDraft', 'cycle-1/3')).resolves.toStrictEqual({
			...kept,
			ordinal: 3,
			explorations: RUNS,
		});
	});

	it('finds an attempt by the ordinal in its cycle or in its round', async () => {
		const database = await migrate({
			attempts: [
				attempt('in-cycle', { cycleUuid: 'cycle-1', position: 1 }),
				attempt('in-round', { kind: 'calibration', roundUuid: 'round-1', position: 0 }),
			],
		});

		await expect(
			database.getFromIndex('attempt', 'cycleUuid-ordinal', ['cycle-1', 1]),
		).resolves.toMatchObject({ uuid: 'in-cycle' });
		await expect(
			database.getFromIndex('attempt', 'roundUuid-ordinal', ['round-1', 0]),
		).resolves.toMatchObject({ uuid: 'in-round' });
	});
});
