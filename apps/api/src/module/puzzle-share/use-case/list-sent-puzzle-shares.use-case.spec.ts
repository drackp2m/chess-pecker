import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { PuzzleShareRepository } from '../puzzle-share.repository';
import { ADA, SHARED, presented, share } from '../test/puzzle-share.fixture';

import { ListSentPuzzleSharesUseCase } from './list-sent-puzzle-shares.use-case';
import { PresentPuzzleSharesUseCase } from './present-puzzle-shares.use-case';

describe('ListSentPuzzleSharesUseCase', () => {
	let useCase: ListSentPuzzleSharesUseCase;

	const puzzleShareRepository = mock<PuzzleShareRepository>();
	const presentPuzzleSharesUseCase = mock<PresentPuzzleSharesUseCase>();

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				ListSentPuzzleSharesUseCase,
				{ provide: PuzzleShareRepository, useValue: puzzleShareRepository },
				{ provide: PresentPuzzleSharesUseCase, useValue: presentPuzzleSharesUseCase },
			],
		}).compile();

		useCase = module.get(ListSentPuzzleSharesUseCase);
	});

	beforeEach(() => {
		mockReset(puzzleShareRepository);
		mockReset(presentPuzzleSharesUseCase);
		puzzleShareRepository.getManySentSince.mockResolvedValue([]);
		presentPuzzleSharesUseCase.execute.mockResolvedValue([]);
	});

	it('reads the feed from the start, fifty at a time, when given no stamp', async () => {
		await useCase.execute(ADA);

		expect(puzzleShareRepository.getManySentSince).toHaveBeenCalledWith('ada', undefined, 50);
	});

	it('reads the feed from the stamp given, as many as asked for', async () => {
		await useCase.execute(ADA, SHARED, 10);

		expect(puzzleShareRepository.getManySentSince).toHaveBeenCalledWith('ada', SHARED, 10);
	});

	it('presents what the caller sent', async () => {
		const challenge = share();
		const page = [presented()];

		puzzleShareRepository.getManySentSince.mockResolvedValue([challenge]);
		presentPuzzleSharesUseCase.execute.mockResolvedValue(page);

		expect(await useCase.execute(ADA)).toBe(page);
		expect(presentPuzzleSharesUseCase.execute).toHaveBeenCalledWith([challenge]);
	});
});
