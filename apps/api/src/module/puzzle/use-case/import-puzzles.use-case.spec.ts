import type { ImportPuzzleItem } from '@chesspecker/api-definitions';
import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { Puzzle } from '../puzzle.entity';
import { PuzzleRepository } from '../puzzle.repository';

import { ImportPuzzlesUseCase } from './import-puzzles.use-case';

describe('ImportPuzzlesUseCase', () => {
	let useCase: ImportPuzzlesUseCase;

	const puzzleRepository = mock<PuzzleRepository>();

	const item = (lichessId: string): ImportPuzzleItem => ({
		lichessId,
		fen: '6k1/5ppp/8/8/8/8/5PPP/5RK1 b - - 0 1',
		moves: ['g8h8', 'f1f8'],
		rating: 1500,
		themes: ['mateIn1'],
	});

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [ImportPuzzlesUseCase, { provide: PuzzleRepository, useValue: puzzleRepository }],
		}).compile();

		useCase = module.get(ImportPuzzlesUseCase);
	});

	beforeEach(() => {
		mockReset(puzzleRepository);
		puzzleRepository.upsertManyByLichessId.mockImplementation((puzzles) =>
			Promise.resolve(puzzles),
		);
	});

	it('lets a failed write through', async () => {
		puzzleRepository.upsertManyByLichessId.mockRejectedValue(new Error('connection lost'));

		await expect(useCase.execute({ puzzles: [item('AbCd1')] })).rejects.toThrow('connection lost');
	});

	it('imports nothing from an empty batch', async () => {
		expect(await useCase.execute({ puzzles: [] })).toStrictEqual({ imported: 0 });
	});

	it('writes every exercise of the batch as it came', async () => {
		await useCase.execute({ puzzles: [item('AbCd1'), item('EfGh2')] });

		const written = puzzleRepository.upsertManyByLichessId.mock.calls[0]?.[0] ?? [];

		expect(written.every((puzzle) => puzzle instanceof Puzzle)).toBe(true);
		expect(written).toMatchObject([item('AbCd1'), item('EfGh2')]);
	});

	it('answers with how many exercises the catalogue took', async () => {
		puzzleRepository.upsertManyByLichessId.mockResolvedValue([new Puzzle(item('AbCd1'))]);

		expect(await useCase.execute({ puzzles: [item('AbCd1'), item('AbCd1')] })).toStrictEqual({
			imported: 1,
		});
	});
});
