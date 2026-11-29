import { TestBed } from '@angular/core/testing';
import type { ApiPuzzle } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { GetPuzzleUseCase } from '@app/use-case/get-puzzle.use-case';

const PUZZLE: ApiPuzzle = {
	uuid: 'puzzle-1',
	lichessId: 'abcde',
	fen: '6k1/5ppp/8/8/8/8/8/R5K1 b - - 0 1',
	moves: ['g8h8', 'a1a8'],
	rating: 1530,
	themes: ['backRankMate'],
};

function configure() {
	const puzzle = vi.fn((_route: string, _request: unknown) => Promise.resolve(PUZZLE));

	TestBed.configureTestingModule({
		providers: [{ provide: ApiSdkService, useValue: { GET: { puzzle } } }],
	});

	return { puzzle, useCase: TestBed.inject(GetPuzzleUseCase) };
}

describe('GetPuzzleUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('lets the failure through when the exercise cannot be fetched', async () => {
		const { puzzle, useCase } = configure();
		const failure = new Error('offline');

		puzzle.mockRejectedValueOnce(failure);

		await expect(useCase.execute('abcde')).rejects.toBe(failure);
	});

	it('asks for the exercise by its Lichess id', async () => {
		const { puzzle, useCase } = configure();

		await useCase.execute('abcde');

		expect(puzzle).toHaveBeenCalledWith('/:lichessId', { path: { lichessId: 'abcde' } });
	});

	it('hands it back ready for the board, named by its Lichess id', async () => {
		const { useCase } = configure();

		await expect(useCase.execute('abcde')).resolves.toStrictEqual({
			id: 'abcde',
			fen: PUZZLE.fen,
			moves: PUZZLE.moves,
			rating: 1530,
			themes: PUZZLE.themes,
			selectedFor: '1500-1599',
		});
	});
});
