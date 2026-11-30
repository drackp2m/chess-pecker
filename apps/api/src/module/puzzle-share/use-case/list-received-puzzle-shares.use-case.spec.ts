import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { PuzzleShareRecipientRepository } from '../puzzle-share-recipient.repository';
import { BOB, presented, recipient, share } from '../test/puzzle-share.fixture';

import { ListReceivedPuzzleSharesUseCase } from './list-received-puzzle-shares.use-case';
import { PresentPuzzleSharesUseCase } from './present-puzzle-shares.use-case';

describe('ListReceivedPuzzleSharesUseCase', () => {
	let useCase: ListReceivedPuzzleSharesUseCase;

	const puzzleShareRecipientRepository = mock<PuzzleShareRecipientRepository>();
	const presentPuzzleSharesUseCase = mock<PresentPuzzleSharesUseCase>();

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				ListReceivedPuzzleSharesUseCase,
				{ provide: PuzzleShareRecipientRepository, useValue: puzzleShareRecipientRepository },
				{ provide: PresentPuzzleSharesUseCase, useValue: presentPuzzleSharesUseCase },
			],
		}).compile();

		useCase = module.get(ListReceivedPuzzleSharesUseCase);
	});

	beforeEach(() => {
		mockReset(puzzleShareRecipientRepository);
		mockReset(presentPuzzleSharesUseCase);
		puzzleShareRecipientRepository.getManyByRecipient.mockResolvedValue([]);
		presentPuzzleSharesUseCase.execute.mockResolvedValue([]);
	});

	it('asks for the last fifty challenges that reached the caller', async () => {
		await useCase.execute(BOB);

		expect(puzzleShareRecipientRepository.getManyByRecipient).toHaveBeenCalledWith('bob', 50);
	});

	it('presents the challenges the addressing rows point at', async () => {
		const one = share({ uuid: 'one' });
		const two = share({ uuid: 'two' });
		const page = [presented({ uuid: 'one' }), presented({ uuid: 'two' })];

		puzzleShareRecipientRepository.getManyByRecipient.mockResolvedValue([
			recipient(one, BOB),
			recipient(two, BOB),
		]);
		presentPuzzleSharesUseCase.execute.mockResolvedValue(page);

		expect(await useCase.execute(BOB)).toBe(page);
		expect(presentPuzzleSharesUseCase.execute).toHaveBeenCalledWith([one, two]);
	});
});
