import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { PuzzleShareRecipientRepository } from '../puzzle-share-recipient.repository';
import { PuzzleShareRepository } from '../puzzle-share.repository';
import { ADA, BOB, CAROL, recipient, share } from '../test/puzzle-share.fixture';

import { GetPuzzleShareUseCase } from './get-puzzle-share.use-case';

describe('GetPuzzleShareUseCase', () => {
	let useCase: GetPuzzleShareUseCase;

	const puzzleShareRepository = mock<PuzzleShareRepository>();
	const puzzleShareRecipientRepository = mock<PuzzleShareRecipientRepository>();
	const challenge = share();

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				GetPuzzleShareUseCase,
				{ provide: PuzzleShareRepository, useValue: puzzleShareRepository },
				{ provide: PuzzleShareRecipientRepository, useValue: puzzleShareRecipientRepository },
			],
		}).compile();

		useCase = module.get(GetPuzzleShareUseCase);
	});

	beforeEach(() => {
		mockReset(puzzleShareRepository);
		mockReset(puzzleShareRecipientRepository);
		puzzleShareRepository.getOne.mockResolvedValue(challenge);
		puzzleShareRecipientRepository.getMany.mockResolvedValue([]);
	});

	it('lets the not found through for a challenge that does not exist', async () => {
		puzzleShareRepository.getOne.mockRejectedValue(
			new NotFoundException('not exists', 'puzzleshare'),
		);

		await expect(useCase.execute(BOB, 'missing')).rejects.toThrow(NotFoundException);
	});

	it('answers not found, and not forbidden, to somebody outside the challenge', async () => {
		const getting = useCase.execute(CAROL, 'share-uuid');

		await expect(getting).rejects.toThrow(NotFoundException);
		await expect(getting).rejects.toMatchObject({ response: { puzzleshare: 'not exists' } });
		expect(puzzleShareRecipientRepository.getMany).toHaveBeenCalledWith(
			{ share: 'share-uuid', recipient: 'carol' },
			{ limit: 1 },
		);
	});

	it('hands the challenge to its sender without looking further', async () => {
		expect(await useCase.execute(ADA, 'share-uuid')).toBe(challenge);
		expect(puzzleShareRepository.getOne).toHaveBeenCalledWith(
			{ uuid: 'share-uuid' },
			{ populate: ['puzzle', 'sender'] },
		);
		expect(puzzleShareRecipientRepository.getMany).not.toHaveBeenCalled();
	});

	it('hands the challenge to somebody it was sent to', async () => {
		puzzleShareRecipientRepository.getMany.mockResolvedValue([recipient(challenge, BOB)]);

		expect(await useCase.execute(BOB, 'share-uuid')).toBe(challenge);
	});
});
