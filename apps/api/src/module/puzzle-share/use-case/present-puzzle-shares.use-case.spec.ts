import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { PuzzleShareAttemptRepository } from '../puzzle-share-attempt.repository';
import { PuzzleShareRecipientRepository } from '../puzzle-share-recipient.repository';
import {
	ADA,
	ANSWERED,
	BOB,
	CAROL,
	answer,
	answered,
	presented,
	recipient,
	share,
	waiting,
} from '../test/puzzle-share.fixture';

import { PresentPuzzleSharesUseCase } from './present-puzzle-shares.use-case';

describe('PresentPuzzleSharesUseCase', () => {
	let useCase: PresentPuzzleSharesUseCase;

	const puzzleShareRecipientRepository = mock<PuzzleShareRecipientRepository>();
	const puzzleShareAttemptRepository = mock<PuzzleShareAttemptRepository>();

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				PresentPuzzleSharesUseCase,
				{ provide: PuzzleShareRecipientRepository, useValue: puzzleShareRecipientRepository },
				{ provide: PuzzleShareAttemptRepository, useValue: puzzleShareAttemptRepository },
			],
		}).compile();

		useCase = module.get(PresentPuzzleSharesUseCase);
	});

	beforeEach(() => {
		mockReset(puzzleShareRecipientRepository);
		mockReset(puzzleShareAttemptRepository);
		puzzleShareRecipientRepository.getManyByShares.mockResolvedValue([]);
		puzzleShareAttemptRepository.getManyByShares.mockResolvedValue([]);
	});

	it('answers nothing for an empty page', async () => {
		expect(await useCase.execute([])).toStrictEqual([]);
	});

	it('asks for the recipients and the answers of the whole page in one go', async () => {
		await useCase.execute([share({ uuid: 'one' }), share({ uuid: 'two' })]);

		expect(puzzleShareRecipientRepository.getManyByShares).toHaveBeenCalledTimes(1);
		expect(puzzleShareRecipientRepository.getManyByShares).toHaveBeenCalledWith(['one', 'two']);
		expect(puzzleShareAttemptRepository.getManyByShares).toHaveBeenCalledTimes(1);
		expect(puzzleShareAttemptRepository.getManyByShares).toHaveBeenCalledWith(['one', 'two']);
	});

	it('presents a challenge nobody answered with everybody waiting', async () => {
		const challenge = share({ message: 'mate in two' });

		puzzleShareRecipientRepository.getManyByShares.mockResolvedValue([
			recipient(challenge, BOB),
			recipient(challenge, CAROL),
		]);

		expect(await useCase.execute([challenge])).toStrictEqual([
			presented({ message: 'mate in two', recipients: [waiting(BOB), waiting(CAROL)] }),
		]);
	});

	it('leaves the time out of an answer the database hands back without one', async () => {
		const challenge = share();
		const stored = answer(challenge, ADA);

		Object.assign(stored, { durationMs: null });
		puzzleShareAttemptRepository.getManyByShares.mockResolvedValue([stored]);

		expect(await useCase.execute([challenge])).toStrictEqual([
			presented({
				sender: {
					...waiting(ADA),
					result: {
						uuid: 'answer-ada',
						solved: true,
						closure: 'found',
						hintUsed: false,
						mistakeCount: 1,
						createdAt: ANSWERED.toISOString(),
					},
				},
			}),
		]);
	});

	it('gives each participant their own answer, the sender included', async () => {
		const challenge = share();

		puzzleShareRecipientRepository.getManyByShares.mockResolvedValue([
			recipient(challenge, BOB),
			recipient(challenge, CAROL),
		]);
		puzzleShareAttemptRepository.getManyByShares.mockResolvedValue([
			answer(challenge, ADA),
			answer(challenge, CAROL),
		]);

		expect(await useCase.execute([challenge])).toStrictEqual([
			presented({ sender: answered(ADA), recipients: [waiting(BOB), answered(CAROL)] }),
		]);
	});

	it('hands each challenge only the rows that hang off it', async () => {
		const one = share({ uuid: 'one' });
		const two = share({ uuid: 'two' });

		puzzleShareRecipientRepository.getManyByShares.mockResolvedValue([
			recipient(two, CAROL),
			recipient(one, BOB),
		]);
		puzzleShareAttemptRepository.getManyByShares.mockResolvedValue([answer(two, CAROL)]);

		expect(await useCase.execute([one, two])).toStrictEqual([
			presented({ uuid: 'one', recipients: [waiting(BOB)] }),
			presented({ uuid: 'two', recipients: [answered(CAROL)] }),
		]);
	});
});
