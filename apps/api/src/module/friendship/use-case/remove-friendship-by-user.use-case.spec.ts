import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { User } from '../../user/user.entity';
import { Friendship } from '../friendship.entity';
import { FriendshipRepository } from '../friendship.repository';

import { RemoveFriendshipByUserUseCase } from './remove-friendship-by-user.use-case';

describe('RemoveFriendshipByUserUseCase', () => {
	let useCase: RemoveFriendshipByUserUseCase;

	const friendshipRepository = mock<FriendshipRepository>();
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				RemoveFriendshipByUserUseCase,
				{ provide: FriendshipRepository, useValue: friendshipRepository },
			],
		}).compile();

		useCase = module.get(RemoveFriendshipByUserUseCase);
	});

	beforeEach(() => {
		mockReset(friendshipRepository);
	});

	it('answers not found when there is nothing between them', async () => {
		friendshipRepository.getActiveBetween.mockResolvedValue(undefined);

		const removing = useCase.execute(ada, 'bob');

		await expect(removing).rejects.toThrow(NotFoundException);
		await expect(removing).rejects.toMatchObject({ response: { friendship: 'not exists' } });
		expect(friendshipRepository.delete).not.toHaveBeenCalled();
	});

	it('deletes the friendship with the other person', async () => {
		const friendship = new Friendship({ requester: bob, addressee: ada });

		friendshipRepository.getActiveBetween.mockResolvedValue(friendship);

		await useCase.execute(ada, 'bob');

		expect(friendshipRepository.getActiveBetween).toHaveBeenCalledWith('ada', 'bob');
		expect(friendshipRepository.delete).toHaveBeenCalledWith(friendship);
	});
});
