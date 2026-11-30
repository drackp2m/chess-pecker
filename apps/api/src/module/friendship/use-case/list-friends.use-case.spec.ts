import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { User } from '../../user/user.entity';
import { FriendshipStatus } from '../definition/friendship-status.enum';
import { Friendship } from '../friendship.entity';
import { FriendshipRepository } from '../friendship.repository';

import { ListFriendsUseCase } from './list-friends.use-case';

describe('ListFriendsUseCase', () => {
	let useCase: ListFriendsUseCase;

	const friendshipRepository = mock<FriendshipRepository>();
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });
	const carol = new User({ uuid: 'carol', username: 'carol' });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				ListFriendsUseCase,
				{ provide: FriendshipRepository, useValue: friendshipRepository },
			],
		}).compile();

		useCase = module.get(ListFriendsUseCase);
	});

	beforeEach(() => {
		mockReset(friendshipRepository);
		friendshipRepository.getManyByUserAndStatus.mockResolvedValue([]);
	});

	it('asks only for the requests that were accepted', async () => {
		await useCase.execute(ada);

		expect(friendshipRepository.getManyByUserAndStatus).toHaveBeenCalledWith(
			'ada',
			FriendshipStatus.Accepted,
		);
	});

	it('answers nobody for a user without friends', async () => {
		expect(await useCase.execute(ada)).toStrictEqual([]);
	});

	it('answers the other one of each friendship, whoever asked', async () => {
		friendshipRepository.getManyByUserAndStatus.mockResolvedValue([
			new Friendship({ requester: ada, addressee: bob }),
			new Friendship({ requester: carol, addressee: ada }),
		]);

		expect(await useCase.execute(ada)).toStrictEqual([bob, carol]);
	});
});
