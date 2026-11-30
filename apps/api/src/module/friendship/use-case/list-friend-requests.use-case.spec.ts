import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { User } from '../../user/user.entity';
import { FriendshipStatus } from '../definition/friendship-status.enum';
import { Friendship } from '../friendship.entity';
import { FriendshipRepository } from '../friendship.repository';

import { ListFriendRequestsUseCase } from './list-friend-requests.use-case';

describe('ListFriendRequestsUseCase', () => {
	let useCase: ListFriendRequestsUseCase;

	const friendshipRepository = mock<FriendshipRepository>();
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });
	const carol = new User({ uuid: 'carol', username: 'carol' });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				ListFriendRequestsUseCase,
				{ provide: FriendshipRepository, useValue: friendshipRepository },
			],
		}).compile();

		useCase = module.get(ListFriendRequestsUseCase);
	});

	beforeEach(() => {
		mockReset(friendshipRepository);
		friendshipRepository.getManyByUserAndStatus.mockResolvedValue([]);
	});

	it('asks only for the requests still waiting for an answer', async () => {
		await useCase.execute(ada);

		expect(friendshipRepository.getManyByUserAndStatus).toHaveBeenCalledWith(
			'ada',
			FriendshipStatus.Pending,
		);
	});

	it('answers both lists empty when nothing is waiting', async () => {
		expect(await useCase.execute(ada)).toStrictEqual({ received: [], sent: [] });
	});

	it('splits what reached the caller from what the caller sent', async () => {
		const fromBob = new Friendship({ requester: bob, addressee: ada });
		const toCarol = new Friendship({ requester: ada, addressee: carol });

		friendshipRepository.getManyByUserAndStatus.mockResolvedValue([fromBob, toCarol]);

		expect(await useCase.execute(ada)).toStrictEqual({ received: [fromBob], sent: [toCarol] });
	});
});
