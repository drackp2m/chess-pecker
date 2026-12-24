import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { UserNotificationType } from '../../notification/definition/user-notification-type.enum';
import { CreateNotificationsUseCase } from '../../notification/use-case/create-notifications.use-case';
import { User } from '../../user/user.entity';
import { UserRepository } from '../../user/user.repository';
import { Friendship } from '../friendship.entity';
import { FriendshipRepository } from '../friendship.repository';
import { UserBlockRepository } from '../user-block.repository';

import { SendFriendRequestUseCase } from './send-friend-request.use-case';

describe('SendFriendRequestUseCase', () => {
	let useCase: SendFriendRequestUseCase;

	const friendshipRepository = mock<FriendshipRepository>();
	const userRepository = mock<UserRepository>();
	const userBlockRepository = mock<UserBlockRepository>();
	const createNotificationsUseCase = mock<CreateNotificationsUseCase>();
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				SendFriendRequestUseCase,
				{ provide: FriendshipRepository, useValue: friendshipRepository },
				{ provide: UserRepository, useValue: userRepository },
				{ provide: UserBlockRepository, useValue: userBlockRepository },
				{ provide: CreateNotificationsUseCase, useValue: createNotificationsUseCase },
			],
		}).compile();

		useCase = module.get(SendFriendRequestUseCase);
	});

	beforeEach(() => {
		mockReset(friendshipRepository);
		mockReset(userRepository);
		mockReset(userBlockRepository);
		mockReset(createNotificationsUseCase);
		createNotificationsUseCase.execute.mockResolvedValue();
		userRepository.getOne.mockResolvedValue(bob);
		userBlockRepository.existsBetween.mockResolvedValue(false);
		friendshipRepository.getActiveBetween.mockResolvedValue(undefined);
		friendshipRepository.insert.mockImplementation((friendship) => Promise.resolve(friendship));
	});

	it('lets the not found through for a username nobody has', async () => {
		userRepository.getOne.mockRejectedValue(new NotFoundException('not exists', 'user'));

		await expect(useCase.execute(ada, { username: 'nobody' })).rejects.toThrow(NotFoundException);
	});

	it('refuses to ask yourself', async () => {
		userRepository.getOne.mockResolvedValue(ada);

		const sending = useCase.execute(ada, { username: 'ada' });

		await expect(sending).rejects.toThrow(PreconditionFailedException);
		await expect(sending).rejects.toMatchObject({ response: { username: 'cannot be yourself' } });
	});

	it('refuses when either of them blocked the other, without saying who', async () => {
		userBlockRepository.existsBetween.mockResolvedValue(true);

		const sending = useCase.execute(ada, { username: 'bob' });

		await expect(sending).rejects.toThrow(ForbiddenException);
		await expect(sending).rejects.toMatchObject({ response: { friendship: 'not allowed' } });
		expect(userBlockRepository.existsBetween).toHaveBeenCalledWith('ada', 'bob');
	});

	it('refuses while a request or a friendship between them is still standing', async () => {
		friendshipRepository.getActiveBetween.mockResolvedValue(
			new Friendship({ requester: bob, addressee: ada }),
		);

		const sending = useCase.execute(ada, { username: 'bob' });

		await expect(sending).rejects.toMatchObject({ response: { friendship: 'already exists' } });
		expect(friendshipRepository.getActiveBetween).toHaveBeenCalledWith('ada', 'bob');
		expect(friendshipRepository.insert).not.toHaveBeenCalled();
		expect(createNotificationsUseCase.execute).not.toHaveBeenCalled();
	});

	it('sends the request to the user named', async () => {
		const friendship = await useCase.execute(ada, { username: 'bob' });

		expect(userRepository.getOne).toHaveBeenCalledWith({ username: 'bob' });
		expect(friendship).toBeInstanceOf(Friendship);
		expect(friendship).toMatchObject({ requester: ada, addressee: bob });
		expect(friendshipRepository.insert).toHaveBeenCalledWith(friendship);
	});

	it('tells the user named who is asking', async () => {
		const friendship = await useCase.execute(ada, { username: 'bob' });

		expect(createNotificationsUseCase.execute).toHaveBeenCalledExactlyOnceWith([
			{ user: bob, type: UserNotificationType.FriendRequest, actor: ada, friendship },
		]);
	});
});
