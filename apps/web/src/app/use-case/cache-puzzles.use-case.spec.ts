import { TestBed } from '@angular/core/testing';
import type { ApiPuzzle } from '@chesspecker/api-definitions';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import { PuzzleRepository } from '@app/repository/puzzle.repository';
import { CachePuzzlesUseCase } from '@app/use-case/cache-puzzles.use-case';

const NOW = new Date('2026-11-29T10:00:00.000Z');

const BEFORE = new Date('2026-08-01T09:00:00.000Z');

function apiPuzzle(lichessId: string, uuid = `puzzle-${lichessId}`): ApiPuzzle {
	return {
		uuid,
		lichessId,
		fen: '6k1/5ppp/8/8/8/8/8/R5K1 b - - 0 1',
		moves: ['g8h8', 'a1a8'],
		rating: 1500,
		themes: ['backRankMate'],
	};
}

function stored(puzzle: ApiPuzzle, over: Partial<PuzzleRow> = {}): PuzzleRow {
	return { ...puzzle, createdAt: BEFORE, updatedAt: BEFORE, syncedAt: BEFORE, ...over };
}

function configure(rows: readonly PuzzleRow[] = []) {
	const table = new Map(rows.map((row) => [row.lichessId, row]));
	const store = {
		get: vi.fn((lichessId: string) => Promise.resolve(table.get(lichessId))),
		put: vi.fn((row: PuzzleRow) => {
			table.set(row.lichessId, row);

			return Promise.resolve(row.lichessId);
		}),
	};
	const repository = {
		runInTransaction: vi.fn(
			(_stores: string[], _mode: string, work: (transaction: unknown) => Promise<void>) =>
				work({ objectStore: () => store }),
		),
	};

	TestBed.configureTestingModule({
		providers: [{ provide: PuzzleRepository, useValue: repository }],
	});

	return { table, store, repository, useCase: TestBed.inject(CachePuzzlesUseCase) };
}

describe('CachePuzzlesUseCase', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(NOW);
	});

	afterEach(() => {
		vi.useRealTimers();
		TestBed.resetTestingModule();
	});

	it('swallows a write this device could not make: the cache is only a shortcut', async () => {
		const { repository, useCase } = configure();

		repository.runInTransaction.mockRejectedValue(new Error('quota exceeded'));

		await expect(useCase.execute([apiPuzzle('AAA11')])).resolves.toBeUndefined();
	});

	it('does not open a transaction for an empty list', async () => {
		const { repository, useCase } = configure();

		await useCase.execute([]);

		expect(repository.runInTransaction).not.toHaveBeenCalled();
	});

	it('does not rewrite a puzzle already stored under the same uuid', async () => {
		const puzzle = apiPuzzle('AAA11');
		const { store, useCase } = configure([stored(puzzle)]);

		await useCase.execute([puzzle]);

		expect(store.put).not.toHaveBeenCalled();
	});

	it('writes a puzzle this device did not have, stamped as synced now', async () => {
		const { table, useCase } = configure();

		await useCase.execute([apiPuzzle('AAA11')]);

		expect(table.get('AAA11')).toEqual({
			...apiPuzzle('AAA11'),
			createdAt: NOW,
			updatedAt: NOW,
			syncedAt: NOW,
		});
	});

	it('rewrites a puzzle stored under another uuid, keeping when it was first stored', async () => {
		const puzzle = apiPuzzle('AAA11');
		const { uuid: _uuid, ...imported } = stored(puzzle, { rating: 1400 });
		const { table, useCase } = configure([imported]);

		await useCase.execute([puzzle]);

		expect(table.get('AAA11')).toEqual({
			...puzzle,
			createdAt: BEFORE,
			updatedAt: NOW,
			syncedAt: NOW,
		});
	});

	it('writes every puzzle of the list in one transaction', async () => {
		const { table, repository, useCase } = configure();

		await useCase.execute([apiPuzzle('AAA11'), apiPuzzle('BBB22')]);

		expect(repository.runInTransaction).toHaveBeenCalledTimes(1);
		expect(repository.runInTransaction).toHaveBeenCalledWith(
			['puzzle'],
			'readwrite',
			expect.any(Function),
		);
		expect([...table.keys()]).toEqual(['AAA11', 'BBB22']);
	});
});
