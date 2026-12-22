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

import { PuzzleEvent, PuzzleExploration } from '@app/definition/puzzle.type';
import { AppSchemaV33 } from '@app/repository/definition/app-schema.interface';
import { AttemptDraftRowV33 } from '@app/repository/definition/attempt-draft-schema.interface';
import { AttemptRowV33 } from '@app/repository/definition/attempt-schema.interface';
import { MigrationReport } from '@app/repository/definition/migration.interface';
import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import { Repository } from '@app/util/repository';

const INITIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const LICHESS_ID = 'AAA11';

const STEPPED_BACK: readonly PuzzleEvent[] = ['e2e4', 'e7e5', 'g1f3', -2];

const CREATED = new Date('2026-12-01T09:00:00.000Z');

const UPDATED = new Date('2026-12-02T18:00:00.000Z');

const SYNCED = new Date('2026-12-02T18:30:00.000Z');

const WAITING = new Date('2026-12-02T19:00:00.000Z');

interface OldTree {
	readonly puzzles?: readonly PuzzleRow[];
	readonly attempts?: readonly AttemptRowV33[];
	readonly drafts?: readonly AttemptDraftRowV33[];
}

interface Migrated {
	readonly database: IDBPDatabase<AppSchemaV33>;
	readonly report: MigrationReport | undefined;
}

function run(at: number, events: readonly PuzzleEvent[]): PuzzleExploration {
	return { at, events };
}

function puzzle(lichessId = LICHESS_ID): PuzzleRow {
	return {
		uuid: `puzzle-${lichessId}`,
		lichessId,
		fen: INITIAL,
		moves: ['e2e4', 'e7e5'],
		rating: 1500,
		themes: [],
		createdAt: CREATED,
		updatedAt: UPDATED,
	};
}

function attempt(uuid: string, over: Partial<AttemptRowV33> = {}): AttemptRowV33 {
	return {
		uuid,
		trainingUuid: 'training-1',
		kind: 'cycle',
		cycleUuid: 'cycle-1',
		position: 1,
		puzzleUuid: `puzzle-${LICHESS_ID}`,
		lichessId: LICHESS_ID,
		durationMs: 4000,
		record: STEPPED_BACK,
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
		cycleUuid: 'cycle-1',
		position: 2,
		puzzleUuid: `puzzle-${LICHESS_ID}`,
		lichessId: LICHESS_ID,
		durationMs: 1200,
		record: STEPPED_BACK,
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

async function seedV32(tree: OldTree): Promise<void> {
	const database = await openDB<AppSchemaV33>('chess-pecker', 32, {
		upgrade: (opened, oldVersion, newVersion, transaction) => {
			void Repository.applyMigrations(opened, oldVersion, newVersion, transaction);
		},
	});

	await Promise.all([
		...(tree.puzzles ?? []).map((row) => database.put('puzzle', row)),
		...(tree.attempts ?? []).map((row) => database.put('attempt', row)),
		...(tree.drafts ?? []).map((row) => database.put('attemptDraft', row)),
	]);

	database.close();
}

async function migrate(tree: OldTree): Promise<Migrated> {
	installIndexedDb();

	await seedV32(tree);

	const reports: Promise<MigrationReport>[] = [];
	const database = await openDB<AppSchemaV33>('chess-pecker', 33, {
		upgrade: (opened, oldVersion, newVersion, transaction) => {
			reports.push(Repository.applyMigrations(opened, oldVersion, newVersion, transaction));
		},
	});
	const [report] = await Promise.all(reports);

	return { database, report };
}

describe('v33, free-play runs anchored ply by ply', () => {
	it('leaves alone a row with no free-play runs, even without its puzzle here', async () => {
		const { database, report } = await migrate({ attempts: [attempt('attempt-1')] });

		await expect(database.get('attempt', 'attempt-1')).resolves.toEqual(attempt('attempt-1'));
		expect(report).toEqual({ droppedExplorations: 0 });
	});

	it('drops the runs of an exercise whose puzzle is not stored here, and counts them', async () => {
		const runs = [run(4, ['c7c5']), run(4, ['b1c3'])];
		const { database, report } = await migrate({
			attempts: [attempt('attempt-1', { freePlayRuns: runs })],
		});

		await expect(database.get('attempt', 'attempt-1')).resolves.toMatchObject({
			freePlayRuns: [],
		});
		expect(report).toEqual({ droppedExplorations: 2 });
	});

	it('counts every ply of a step taken before the run opened', async () => {
		const record: PuzzleEvent[] = ['e2e4', 'e7e5', -2, 'd2d4'];
		const { database } = await migrate({
			puzzles: [puzzle()],
			attempts: [attempt('attempt-1', { record, freePlayRuns: [run(4, ['d7d5'])] })],
		});

		await expect(database.get('attempt', 'attempt-1')).resolves.toMatchObject({
			freePlayRuns: [run(5, ['d7d5'])],
		});
	});

	it('opens a run after the whole step it hangs from when its moves are legal there', async () => {
		const { database } = await migrate({
			puzzles: [puzzle()],
			attempts: [attempt('attempt-1', { freePlayRuns: [run(4, ['c7c5'])] })],
		});

		await expect(database.get('attempt', 'attempt-1')).resolves.toMatchObject({
			freePlayRuns: [run(5, ['c7c5'])],
		});
	});

	it('takes one ply less of the step when the whole of it leaves a move illegal', async () => {
		const { database } = await migrate({
			puzzles: [puzzle()],
			attempts: [attempt('attempt-1', { freePlayRuns: [run(4, ['b1c3'])] })],
		});

		await expect(database.get('attempt', 'attempt-1')).resolves.toMatchObject({
			freePlayRuns: [run(4, ['b1c3'])],
		});
	});

	it('drops the run that fits no cut of the step and keeps the rest', async () => {
		const runs = [run(4, ['c7c5']), run(4, ['e2e4'])];
		const { database, report } = await migrate({
			puzzles: [puzzle()],
			attempts: [attempt('attempt-1', { freePlayRuns: runs })],
		});

		await expect(database.get('attempt', 'attempt-1')).resolves.toMatchObject({
			freePlayRuns: [run(5, ['c7c5'])],
		});
		expect(report).toEqual({ droppedExplorations: 1 });
	});

	it('repairs the drafts as the attempts and adds up what both dropped', async () => {
		const { database, report } = await migrate({
			puzzles: [puzzle()],
			attempts: [attempt('attempt-1', { freePlayRuns: [run(4, ['e2e4'])] })],
			drafts: [draft('slot-1', { freePlayRuns: [run(4, ['b1c3']), run(4, ['e2e4'])] })],
		});

		await expect(database.get('attemptDraft', 'slot-1')).resolves.toMatchObject({
			freePlayRuns: [run(4, ['b1c3'])],
		});
		expect(report).toEqual({ droppedExplorations: 2 });
	});

	it('keeps the rest of the row as it was, upload marks included', async () => {
		const row = attempt('attempt-1', {
			freePlayRuns: [run(4, ['c7c5'])],
			clientRef: 'attempt-1',
			syncedAt: SYNCED,
			pendingSince: WAITING,
		});
		const { database } = await migrate({ puzzles: [puzzle()], attempts: [row] });

		await expect(database.get('attempt', 'attempt-1')).resolves.toEqual({
			...row,
			freePlayRuns: [run(5, ['c7c5'])],
		});
	});
});
