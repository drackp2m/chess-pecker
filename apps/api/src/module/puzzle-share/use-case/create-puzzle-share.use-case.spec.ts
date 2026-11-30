import type { CreatePuzzleShareRequest } from '@chesspecker/api-definitions';
import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { ListFriendsUseCase } from '../../friendship/use-case/list-friends.use-case';
import { UserNotificationType } from '../../notification/definition/user-notification-type.enum';
import { CreateNotificationsUseCase } from '../../notification/use-case/create-notifications.use-case';
import { PuzzleRepository } from '../../puzzle/puzzle.repository';
import { PuzzleAttempt } from '../../training/puzzle-attempt.entity';
import { PuzzleAttemptRepository } from '../../training/puzzle-attempt.repository';
import { PuzzleShareAttempt } from '../puzzle-share-attempt.entity';
import { PuzzleShareRecipient } from '../puzzle-share-recipient.entity';
import { PuzzleShare } from '../puzzle-share.entity';
import { PuzzleShareRepository } from '../puzzle-share.repository';
import { ADA, BOB, CAROL, PUZZLE, RESULT, presented } from '../test/puzzle-share.fixture';

import { CreatePuzzleShareUseCase } from './create-puzzle-share.use-case';
import { PresentPuzzleShareUseCase } from './present-puzzle-share.use-case';

describe('CreatePuzzleShareUseCase', () => {
	let useCase: CreatePuzzleShareUseCase;

	const puzzleShareRepository = mock<PuzzleShareRepository>();
	const puzzleRepository = mock<PuzzleRepository>();
	const puzzleAttemptRepository = mock<PuzzleAttemptRepository>();
	const listFriendsUseCase = mock<ListFriendsUseCase>();
	const createNotificationsUseCase = mock<CreateNotificationsUseCase>();
	const presentPuzzleShareUseCase = mock<PresentPuzzleShareUseCase>();

	const request = (over: Partial<CreatePuzzleShareRequest> = {}): CreatePuzzleShareRequest => ({
		lichessId: 'AbCd1',
		recipientUuids: ['bob'],
		...over,
	});

	const inserted = (): Parameters<PuzzleShareRepository['insertChallenge']> => {
		const call = puzzleShareRepository.insertChallenge.mock.calls[0];

		if (undefined === call) {
			throw new Error('insertChallenge was never called');
		}

		return call;
	};

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				CreatePuzzleShareUseCase,
				{ provide: PuzzleShareRepository, useValue: puzzleShareRepository },
				{ provide: PuzzleRepository, useValue: puzzleRepository },
				{ provide: PuzzleAttemptRepository, useValue: puzzleAttemptRepository },
				{ provide: ListFriendsUseCase, useValue: listFriendsUseCase },
				{ provide: CreateNotificationsUseCase, useValue: createNotificationsUseCase },
				{ provide: PresentPuzzleShareUseCase, useValue: presentPuzzleShareUseCase },
			],
		}).compile();

		useCase = module.get(CreatePuzzleShareUseCase);
	});

	beforeEach(() => {
		mockReset(puzzleShareRepository);
		mockReset(puzzleRepository);
		mockReset(puzzleAttemptRepository);
		mockReset(listFriendsUseCase);
		mockReset(createNotificationsUseCase);
		mockReset(presentPuzzleShareUseCase);

		puzzleRepository.getOne.mockResolvedValue(PUZZLE);
		listFriendsUseCase.execute.mockResolvedValue([BOB, CAROL]);
		puzzleAttemptRepository.getMany.mockResolvedValue([]);
		puzzleShareRepository.insertChallenge.mockImplementation((share) => Promise.resolve(share));
		createNotificationsUseCase.execute.mockResolvedValue();
		presentPuzzleShareUseCase.execute.mockResolvedValue(presented());
	});

	it('lets the not found through for an exercise outside the catalogue', async () => {
		puzzleRepository.getOne.mockRejectedValue(new NotFoundException('not exists', 'puzzle'));

		await expect(useCase.execute(ADA, request())).rejects.toThrow(NotFoundException);
		expect(puzzleRepository.getOne).toHaveBeenCalledWith({ lichessId: 'AbCd1' });
		expect(puzzleShareRepository.insertChallenge).not.toHaveBeenCalled();
	});

	it('refuses a challenge sent to yourself', async () => {
		const creating = useCase.execute(ADA, request({ recipientUuids: ['bob', 'ada'] }));

		await expect(creating).rejects.toThrow(PreconditionFailedException);
		await expect(creating).rejects.toMatchObject({
			response: { recipientUuids: 'cannot be yourself' },
		});
		expect(puzzleShareRepository.insertChallenge).not.toHaveBeenCalled();
	});

	it('refuses a challenge to somebody who is not a friend, without saying who they are', async () => {
		const creating = useCase.execute(ADA, request({ recipientUuids: ['bob', 'stranger'] }));

		await expect(creating).rejects.toThrow(ForbiddenException);
		await expect(creating).rejects.toMatchObject({ response: { recipientUuids: 'not a friend' } });
		expect(listFriendsUseCase.execute).toHaveBeenCalledWith(ADA);
		expect(puzzleShareRepository.insertChallenge).not.toHaveBeenCalled();
	});

	it('sends it once to a friend named twice', async () => {
		await useCase.execute(ADA, request({ recipientUuids: ['bob', 'bob'] }));

		const [, recipients] = inserted();

		expect(recipients.map((row) => row.recipient)).toStrictEqual([BOB]);
	});

	it('asks for no attempt when the board recorded none', async () => {
		await useCase.execute(ADA, request());

		const [share] = inserted();

		expect(puzzleAttemptRepository.getMany).not.toHaveBeenCalled();
		expect(share.sourceAttempt).toBeUndefined();
	});

	it("looks the attempt up among the sender's own, and goes without it when it is not there", async () => {
		await useCase.execute(ADA, request({ attemptUuid: 'attempt-uuid' }));

		const [share] = inserted();

		expect(puzzleAttemptRepository.getMany).toHaveBeenCalledWith(
			{ uuid: 'attempt-uuid', training: { user: 'ada' } },
			{ limit: 1 },
		);
		expect(share.sourceAttempt).toBeUndefined();
	});

	it('points the challenge at the attempt it came out of', async () => {
		const attempt = new PuzzleAttempt({ uuid: 'attempt-uuid' });

		puzzleAttemptRepository.getMany.mockResolvedValue([attempt]);

		await useCase.execute(ADA, request({ attemptUuid: 'attempt-uuid' }));

		const [share] = inserted();

		expect(share.sourceAttempt).toBe(attempt);
	});

	it('writes the challenge, a row for each friend and no answer when the sender gave none', async () => {
		await useCase.execute(
			ADA,
			request({ recipientUuids: ['bob', 'carol'], message: 'mate in two' }),
		);

		const [share, recipients, senderAttempt] = inserted();

		expect(share).toBeInstanceOf(PuzzleShare);
		expect(share).toMatchObject({ sender: ADA, puzzle: PUZZLE, message: 'mate in two' });
		expect(recipients.every((row) => row instanceof PuzzleShareRecipient)).toBe(true);
		expect(recipients.map((row) => [row.share, row.recipient])).toStrictEqual([
			[share, BOB],
			[share, CAROL],
		]);
		expect(senderAttempt).toBeUndefined();
	});

	it("writes the sender's answer with the challenge", async () => {
		await useCase.execute(ADA, request({ result: RESULT }));

		const [share, , senderAttempt] = inserted();

		expect(senderAttempt).toBeInstanceOf(PuzzleShareAttempt);
		expect(senderAttempt).toMatchObject({ share, user: ADA, ...RESULT });
	});

	it('tells each friend it reached them', async () => {
		await useCase.execute(ADA, request({ recipientUuids: ['bob', 'carol'] }));

		const [share] = inserted();

		expect(createNotificationsUseCase.execute).toHaveBeenCalledWith([
			{ user: BOB, type: UserNotificationType.PuzzleShareReceived, actor: ADA, share },
			{ user: CAROL, type: UserNotificationType.PuzzleShareReceived, actor: ADA, share },
		]);
	});

	it('answers with the challenge it wrote', async () => {
		const answer = presented({ message: 'mate in two' });

		presentPuzzleShareUseCase.execute.mockResolvedValue(answer);

		expect(await useCase.execute(ADA, request())).toBe(answer);

		const [share] = inserted();

		expect(presentPuzzleShareUseCase.execute).toHaveBeenCalledWith(share);
	});
});
