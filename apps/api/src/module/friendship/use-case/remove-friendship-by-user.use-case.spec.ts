import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { User } from '../../user/user.entity';
import { Friendship } from '../friendship.entity';
import { FriendshipRepository } from '../friendship.repository';

import { CloseFriendshipUseCase } from './close-friendship.use-case';
import { RemoveFriendshipByUserUseCase } from './remove-friendship-by-user.use-case';

describe('RemoveFriendshipByUserUseCase', () => {
	let useCase: RemoveFriendshipByUserUseCase;

	const friendshipRepository = mock<FriendshipRepository>();
	const closeFriendshipUseCase = mock<CloseFriendshipUseCase>();
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				RemoveFriendshipByUserUseCase,
				{ provide: FriendshipRepository, useValue: friendshipRepository },
				{ provide: CloseFriendshipUseCase, useValue: closeFriendshipUseCase },
			],
		}).compile();

		useCase = module.get(RemoveFriendshipByUserUseCase);
	});

	beforeEach(() => {
		mockReset(friendshipRepository);
		mockReset(closeFriendshipUseCase);
	});

	it('answers not found when there is nothing between them', async () => {
		friendshipRepository.getActiveBetween.mockResolvedValue(undefined);

		const removing = useCase.execute(ada, 'bob');

		await expect(removing).rejects.toThrow(NotFoundException);
		await expect(removing).rejects.toMatchObject({ response: { friendship: 'not exists' } });
		expect(closeFriendshipUseCase.execute).not.toHaveBeenCalled();
	});

	it('closes the friendship with the other person', async () => {
		const friendship = new Friendship({ requester: bob, addressee: ada });

		friendshipRepository.getActiveBetween.mockResolvedValue(friendship);

		await useCase.execute(ada, 'bob');

		expect(friendshipRepository.getActiveBetween).toHaveBeenCalledWith('ada', 'bob');
		expect(closeFriendshipUseCase.execute).toHaveBeenCalledWith(friendship);
	});
});
