import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { Puzzle } from '../puzzle.entity';
import { PuzzleRepository } from '../puzzle.repository';

import { GetPuzzleUseCase } from './get-puzzle.use-case';

describe('GetPuzzleUseCase', () => {
	let useCase: GetPuzzleUseCase;

	const puzzleRepository = mock<PuzzleRepository>();

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [GetPuzzleUseCase, { provide: PuzzleRepository, useValue: puzzleRepository }],
		}).compile();

		useCase = module.get(GetPuzzleUseCase);
	});

	beforeEach(() => {
		mockReset(puzzleRepository);
	});

	it('lets the not found through for an exercise outside the catalogue', async () => {
		puzzleRepository.getOne.mockRejectedValue(new NotFoundException('not exists', 'puzzle'));

		await expect(useCase.execute('ZZZZZ')).rejects.toThrow(NotFoundException);
	});

	it('finds the exercise by its Lichess id', async () => {
		const puzzle = new Puzzle({ lichessId: 'AbCd1' });

		puzzleRepository.getOne.mockResolvedValue(puzzle);

		expect(await useCase.execute('AbCd1')).toBe(puzzle);
		expect(puzzleRepository.getOne).toHaveBeenCalledWith({ lichessId: 'AbCd1' });
	});
});
