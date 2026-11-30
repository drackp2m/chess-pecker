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

import { Puzzle } from '@app/definition/puzzle.type';
import { PuzzleSetRepository } from '@app/repository/puzzle-set.repository';
import { PuzzleRepository } from '@app/repository/puzzle.repository';
import { ImportPuzzleSetUseCase } from '@app/use-case/import-puzzle-set.use-case';

const DOWNLOADED = new Date('2026-08-01T10:00:00.000Z');

function puzzle(id: string): Puzzle {
	return {
		id,
		fen: '6k1/5ppp/8/8/8/8/5PPP/5RK1 b - - 0 1',
		moves: ['g8h8', 'f1f8'],
		rating: 1500,
		themes: ['mateIn1'],
		selectedFor: '1500-1599',
	};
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
		importPuzzleSet: TestBed.inject(ImportPuzzleSetUseCase),
	};
}

describe('ImportPuzzleSetUseCase', () => {
	let setup: ReturnType<typeof configure>;

	beforeEach(() => {
		setup = configure();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('saves no set when its exercises cannot be written', async () => {
		vi.spyOn(setup.puzzles, 'transaction').mockRejectedValue(new Error('quota exceeded'));

		await expect(setup.importPuzzleSet.execute('Mates', [puzzle('AbCd1')])).rejects.toThrow(
			'quota exceeded',
		);
		expect(await setup.sets.list('puzzleSet')).toEqual([]);
	});

	it('stores the set under its name, with its exercises in order', async () => {
		const stored = await setup.importPuzzleSet.execute('Mates', [puzzle('AbCd1'), puzzle('EfGh2')]);
		const set = await setup.sets.find('puzzleSet', stored.uuid);

		expect(stored.name).toBe('Mates');
		expect(set?.lichessIds).toEqual(['AbCd1', 'EfGh2']);
		expect(await setup.puzzles.count('puzzle')).toBe(2);
	});

	it('keeps what an earlier download left on an exercise it imports again', async () => {
		await setup.puzzles.upsert('puzzle', {
			lichessId: 'AbCd1',
			uuid: 'uuid-server',
			fen: puzzle('AbCd1').fen,
			moves: ['g8h8', 'f1f8'],
			rating: 1500,
			themes: ['mateIn1'],
			createdAt: DOWNLOADED,
			updatedAt: DOWNLOADED,
			syncedAt: DOWNLOADED,
		});

		await setup.importPuzzleSet.execute('Mates', [puzzle('AbCd1')]);

		expect(await setup.puzzles.find('puzzle', 'AbCd1')).toMatchObject({
			uuid: 'uuid-server',
			createdAt: DOWNLOADED,
			syncedAt: DOWNLOADED,
		});
	});
});
