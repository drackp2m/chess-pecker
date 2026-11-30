import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { UserNotificationType } from '../../notification/definition/user-notification-type.enum';
import { CreateNotificationsUseCase } from '../../notification/use-case/create-notifications.use-case';
import { PuzzleShareAttempt } from '../puzzle-share-attempt.entity';
import { PuzzleShareAttemptRepository } from '../puzzle-share-attempt.repository';
import { PuzzleShareRecipientRepository } from '../puzzle-share-recipient.repository';
import { PuzzleShare } from '../puzzle-share.entity';
import { PuzzleShareRepository } from '../puzzle-share.repository';
import {
	ADA,
	ANSWERED,
	BOB,
	CAROL,
	RESULT,
	answer,
	presented,
	recipient,
	share,
} from '../test/puzzle-share.fixture';

import { GetPuzzleShareUseCase } from './get-puzzle-share.use-case';
import { PresentPuzzleShareUseCase } from './present-puzzle-share.use-case';
import { SubmitPuzzleShareAttemptUseCase } from './submit-puzzle-share-attempt.use-case';

describe('SubmitPuzzleShareAttemptUseCase', () => {
	let useCase: SubmitPuzzleShareAttemptUseCase;
	let challenge: PuzzleShare;

	const puzzleShareAttemptRepository = mock<PuzzleShareAttemptRepository>();
	const puzzleShareRecipientRepository = mock<PuzzleShareRecipientRepository>();
	const puzzleShareRepository = mock<PuzzleShareRepository>();
	const getPuzzleShareUseCase = mock<GetPuzzleShareUseCase>();
	const createNotificationsUseCase = mock<CreateNotificationsUseCase>();
	const presentPuzzleShareUseCase = mock<PresentPuzzleShareUseCase>();

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				SubmitPuzzleShareAttemptUseCase,
				{ provide: PuzzleShareAttemptRepository, useValue: puzzleShareAttemptRepository },
				{ provide: PuzzleShareRecipientRepository, useValue: puzzleShareRecipientRepository },
				{ provide: PuzzleShareRepository, useValue: puzzleShareRepository },
				{ provide: GetPuzzleShareUseCase, useValue: getPuzzleShareUseCase },
				{ provide: CreateNotificationsUseCase, useValue: createNotificationsUseCase },
				{ provide: PresentPuzzleShareUseCase, useValue: presentPuzzleShareUseCase },
			],
		}).compile();

		useCase = module.get(SubmitPuzzleShareAttemptUseCase);
	});

	beforeEach(() => {
		mockReset(puzzleShareAttemptRepository);
		mockReset(puzzleShareRecipientRepository);
		mockReset(puzzleShareRepository);
		mockReset(getPuzzleShareUseCase);
		mockReset(createNotificationsUseCase);
		mockReset(presentPuzzleShareUseCase);

		challenge = share();

		getPuzzleShareUseCase.execute.mockResolvedValue(challenge);
		puzzleShareAttemptRepository.getMany.mockResolvedValue([]);
		puzzleShareAttemptRepository.insert.mockImplementation((attempt) => Promise.resolve(attempt));
		puzzleShareRepository.touch.mockResolvedValue();
		puzzleShareRecipientRepository.getManyByShares.mockResolvedValue([
			recipient(challenge, BOB),
			recipient(challenge, CAROL),
		]);
		createNotificationsUseCase.execute.mockResolvedValue();
		presentPuzzleShareUseCase.execute.mockResolvedValue(presented());

		vi.useFakeTimers();
		vi.setSystemTime(ANSWERED);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('lets the not found through for a challenge the caller is not in', async () => {
		getPuzzleShareUseCase.execute.mockRejectedValue(
			new NotFoundException('not exists', 'puzzleshare'),
		);

		await expect(useCase.execute(CAROL, 'share-uuid', RESULT)).rejects.toThrow(NotFoundException);
		expect(getPuzzleShareUseCase.execute).toHaveBeenCalledWith(CAROL, 'share-uuid');
		expect(puzzleShareAttemptRepository.insert).not.toHaveBeenCalled();
	});

	it('refuses a second answer from the same participant, and leaves everything as it was', async () => {
		puzzleShareAttemptRepository.getMany.mockResolvedValue([answer(challenge, BOB)]);

		const answering = useCase.execute(BOB, 'share-uuid', RESULT);

		await expect(answering).rejects.toThrow(PreconditionFailedException);
		await expect(answering).rejects.toMatchObject({
			response: { puzzleShare: 'already answered' },
		});
		expect(puzzleShareAttemptRepository.getMany).toHaveBeenCalledWith(
			{ share: 'share-uuid', user: 'bob' },
			{ limit: 1 },
		);
		expect(puzzleShareAttemptRepository.insert).not.toHaveBeenCalled();
		expect(puzzleShareRepository.touch).not.toHaveBeenCalled();
		expect(createNotificationsUseCase.execute).not.toHaveBeenCalled();
	});

	it("stores the participant's answer as it came", async () => {
		await useCase.execute(BOB, 'share-uuid', RESULT);

		const stored = puzzleShareAttemptRepository.insert.mock.calls[0]?.[0];

		expect(stored).toBeInstanceOf(PuzzleShareAttempt);
		expect(stored).toMatchObject({ share: challenge, user: BOB, ...RESULT });
	});

	it("moves the challenge's clock, on the row and on what goes back out", async () => {
		await useCase.execute(BOB, 'share-uuid', RESULT);

		expect(puzzleShareRepository.touch).toHaveBeenCalledWith('share-uuid', ANSWERED);
		expect(presentPuzzleShareUseCase.execute).toHaveBeenCalledWith(
			expect.objectContaining({ uuid: 'share-uuid', updatedAt: ANSWERED }),
		);
	});

	it('tells everybody else in the challenge, the sender included, but not the one who answered', async () => {
		await useCase.execute(BOB, 'share-uuid', RESULT);

		expect(puzzleShareRecipientRepository.getManyByShares).toHaveBeenCalledWith(['share-uuid']);
		expect(createNotificationsUseCase.execute).toHaveBeenCalledWith([
			{ user: ADA, type: UserNotificationType.PuzzleShareSolved, actor: BOB, share: challenge },
			{ user: CAROL, type: UserNotificationType.PuzzleShareSolved, actor: BOB, share: challenge },
		]);
	});

	it('tells only the recipients when it is the sender who answers', async () => {
		await useCase.execute(ADA, 'share-uuid', RESULT);

		expect(createNotificationsUseCase.execute).toHaveBeenCalledWith([
			{ user: BOB, type: UserNotificationType.PuzzleShareSolved, actor: ADA, share: challenge },
			{ user: CAROL, type: UserNotificationType.PuzzleShareSolved, actor: ADA, share: challenge },
		]);
	});

	it('answers with the challenge as it stands after the answer', async () => {
		const after = presented({ updatedAt: ANSWERED.toISOString() });

		presentPuzzleShareUseCase.execute.mockResolvedValue(after);

		expect(await useCase.execute(BOB, 'share-uuid', RESULT)).toBe(after);
	});
});
