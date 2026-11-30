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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import { PuzzleSetRow } from '@app/repository/definition/puzzle-set-schema.interface';
import { PuzzleSetRepository } from '@app/repository/puzzle-set.repository';
import { PuzzleRepository } from '@app/repository/puzzle.repository';
import { GetLastPuzzleSetUseCase } from '@app/use-case/get-last-puzzle-set.use-case';

const EARLIER = new Date('2026-08-01T10:00:00.000Z');
const LATER = new Date('2026-08-02T10:00:00.000Z');

function row(lichessId: string): PuzzleRow {
	return {
		lichessId,
		fen: '6k1/5ppp/8/8/8/8/5PPP/5RK1 b - - 0 1',
		moves: ['g8h8', 'f1f8'],
		rating: 1500,
		themes: ['mateIn1'],
		createdAt: EARLIER,
		updatedAt: EARLIER,
	};
}

function set(uuid: string, createdAt: Date, lichessIds: readonly string[]): PuzzleSetRow {
	return { uuid, name: uuid, lichessIds, createdAt, updatedAt: createdAt };
}

function configure() {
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

	TestBed.resetTestingModule();

	return {
		puzzles: TestBed.inject(PuzzleRepository),
		sets: TestBed.inject(PuzzleSetRepository),
		getLastPuzzleSet: TestBed.inject(GetLastPuzzleSetUseCase),
	};
}

describe('GetLastPuzzleSetUseCase', () => {
	let setup: ReturnType<typeof configure>;

	beforeEach(() => {
		setup = configure();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('fails when the sets cannot be read', async () => {
		vi.spyOn(setup.sets, 'findLatest').mockRejectedValue(new Error('database closed'));

		await expect(setup.getLastPuzzleSet.execute()).rejects.toThrow('database closed');
	});

	it('finds nothing before anything was imported', async () => {
		expect(await setup.getLastPuzzleSet.execute()).toBeUndefined();
	});

	it('reopens the last set imported, with its exercises in order', async () => {
		await setup.puzzles.upsertMany('puzzle', [row('AbCd1'), row('EfGh2')]);
		await setup.sets.upsertMany('puzzleSet', [
			set('later', LATER, ['EfGh2', 'AbCd1']),
			set('earlier', EARLIER, ['AbCd1']),
		]);

		const last = await setup.getLastPuzzleSet.execute();

		expect(last?.uuid).toBe('later');
		expect(last?.puzzles.map((puzzle) => puzzle.id)).toEqual(['EfGh2', 'AbCd1']);
	});

	it('leaves out an exercise that is no longer on the device', async () => {
		await setup.puzzles.upsert('puzzle', row('AbCd1'));
		await setup.sets.upsert('puzzleSet', set('only', EARLIER, ['AbCd1', 'Gone9']));

		const last = await setup.getLastPuzzleSet.execute();

		expect(last?.puzzles.map((puzzle) => puzzle.id)).toEqual(['AbCd1']);
	});
});
