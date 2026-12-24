import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { UserNotificationType } from '../../notification/definition/user-notification-type.enum';
import { CreateNotificationsUseCase } from '../../notification/use-case/create-notifications.use-case';
import { User } from '../../user/user.entity';
import { FriendshipStatus } from '../definition/friendship-status.enum';
import { Friendship } from '../friendship.entity';
import { FriendshipRepository } from '../friendship.repository';

import { AnswerFriendRequestUseCase } from './answer-friend-request.use-case';

describe('AnswerFriendRequestUseCase', () => {
	let useCase: AnswerFriendRequestUseCase;

	const friendshipRepository = mock<FriendshipRepository>();
	const createNotificationsUseCase = mock<CreateNotificationsUseCase>();
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });

	const request = (status = FriendshipStatus.Pending): Friendship =>
		new Friendship({ uuid: 'friendship-uuid', requester: ada, addressee: bob, status });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				AnswerFriendRequestUseCase,
				{ provide: FriendshipRepository, useValue: friendshipRepository },
				{ provide: CreateNotificationsUseCase, useValue: createNotificationsUseCase },
			],
		}).compile();

		useCase = module.get(AnswerFriendRequestUseCase);
	});

	beforeEach(() => {
		mockReset(friendshipRepository);
		mockReset(createNotificationsUseCase);
		createNotificationsUseCase.execute.mockResolvedValue();
		friendshipRepository.getOne.mockResolvedValue(request());
		friendshipRepository.update.mockImplementation((friendship) => Promise.resolve(friendship));
	});

	it('lets the not found through for a request that does not exist', async () => {
		friendshipRepository.getOne.mockRejectedValue(
			new NotFoundException('not exists', 'friendship'),
		);

		await expect(useCase.execute(bob, 'missing', FriendshipStatus.Accepted)).rejects.toThrow(
			NotFoundException,
		);
	});

	it('refuses an answer from the one who sent the request', async () => {
		const answering = useCase.execute(ada, 'friendship-uuid', FriendshipStatus.Accepted);

		await expect(answering).rejects.toThrow(ForbiddenException);
		await expect(answering).rejects.toMatchObject({ response: { friendship: 'not allowed' } });
		expect(friendshipRepository.update).not.toHaveBeenCalled();
	});

	it('refuses to answer a request twice', async () => {
		friendshipRepository.getOne.mockResolvedValue(request(FriendshipStatus.Declined));

		const answering = useCase.execute(bob, 'friendship-uuid', FriendshipStatus.Accepted);

		await expect(answering).rejects.toThrow(PreconditionFailedException);
		await expect(answering).rejects.toMatchObject({
			response: { friendship: 'already answered' },
		});
		expect(friendshipRepository.update).not.toHaveBeenCalled();
	});

	it('accepts a pending request addressed to the caller, and tells who sent it', async () => {
		const answered = await useCase.execute(bob, 'friendship-uuid', FriendshipStatus.Accepted);

		expect(answered.status).toStrictEqual(FriendshipStatus.Accepted);
		expect(friendshipRepository.update).toHaveBeenCalledWith(answered);
		expect(createNotificationsUseCase.execute).toHaveBeenCalledExactlyOnceWith([
			{
				user: ada,
				type: UserNotificationType.FriendRequestAccepted,
				actor: bob,
				friendship: answered,
			},
		]);
	});

	it('declines a pending request addressed to the caller without telling anybody', async () => {
		const answered = await useCase.execute(bob, 'friendship-uuid', FriendshipStatus.Declined);

		expect(answered.status).toStrictEqual(FriendshipStatus.Declined);
		expect(createNotificationsUseCase.execute).not.toHaveBeenCalled();
	});
});
