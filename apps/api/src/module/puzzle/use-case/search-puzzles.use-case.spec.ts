import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { Puzzle } from '../puzzle.entity';
import { PuzzleRepository } from '../puzzle.repository';

import { SearchPuzzlesUseCase } from './search-puzzles.use-case';

describe('SearchPuzzlesUseCase', () => {
	let useCase: SearchPuzzlesUseCase;

	const puzzleRepository = mock<PuzzleRepository>();

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [SearchPuzzlesUseCase, { provide: PuzzleRepository, useValue: puzzleRepository }],
		}).compile();

		useCase = module.get(SearchPuzzlesUseCase);
	});

	beforeEach(() => {
		mockReset(puzzleRepository);
		puzzleRepository.getMany.mockResolvedValue([]);
	});

	const query = (): unknown => puzzleRepository.getMany.mock.calls[0]?.[0];

	const options = (): unknown => puzzleRepository.getMany.mock.calls[0]?.[1];

	it('filters by nothing when nothing is asked for', async () => {
		await useCase.execute({});

		expect(query()).toStrictEqual({});
	});

	it('filters from a lowest rating only', async () => {
		await useCase.execute({ ratingMin: 1200 });

		expect(query()).toStrictEqual({ rating: { $gte: 1200 } });
	});

	it('filters up to a highest rating only', async () => {
		await useCase.execute({ ratingMax: 1800 });

		expect(query()).toStrictEqual({ rating: { $lte: 1800 } });
	});

	it('filters between both ratings', async () => {
		await useCase.execute({ ratingMin: 1200, ratingMax: 1800 });

		expect(query()).toStrictEqual({ rating: { $gte: 1200, $lte: 1800 } });
	});

	it('ignores an empty list of themes', async () => {
		await useCase.execute({ themes: [] });

		expect(query()).toStrictEqual({});
	});

	it('asks for every theme given', async () => {
		await useCase.execute({ themes: ['fork', 'pin'] });

		expect(query()).toStrictEqual({ themes: { $contains: ['fork', 'pin'] } });
	});

	it('serves the first fifty by rating unless told otherwise', async () => {
		await useCase.execute({});

		expect(options()).toStrictEqual({ limit: 50, offset: 0, orderBy: { rating: 'asc' } });
	});

	it('takes the page it is given', async () => {
		await useCase.execute({ limit: 10, offset: 20 });

		expect(options()).toStrictEqual({ limit: 10, offset: 20, orderBy: { rating: 'asc' } });
	});

	it('answers with what the catalogue found', async () => {
		const puzzle = new Puzzle({ lichessId: 'AbCd1' });

		puzzleRepository.getMany.mockResolvedValue([puzzle]);

		expect(await useCase.execute({})).toStrictEqual([puzzle]);
	});
});
