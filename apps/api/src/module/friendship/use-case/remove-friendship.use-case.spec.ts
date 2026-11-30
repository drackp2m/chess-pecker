import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { User } from '../../user/user.entity';
import { Friendship } from '../friendship.entity';
import { FriendshipRepository } from '../friendship.repository';

import { RemoveFriendshipUseCase } from './remove-friendship.use-case';

describe('RemoveFriendshipUseCase', () => {
	let useCase: RemoveFriendshipUseCase;

	const friendshipRepository = mock<FriendshipRepository>();
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });
	const carol = new User({ uuid: 'carol', username: 'carol' });
	const friendship = new Friendship({ uuid: 'friendship-uuid', requester: ada, addressee: bob });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				RemoveFriendshipUseCase,
				{ provide: FriendshipRepository, useValue: friendshipRepository },
			],
		}).compile();

		useCase = module.get(RemoveFriendshipUseCase);
	});

	beforeEach(() => {
		mockReset(friendshipRepository);
		friendshipRepository.getOne.mockResolvedValue(friendship);
	});

	it('lets the not found through for a friendship that does not exist', async () => {
		friendshipRepository.getOne.mockRejectedValue(
			new NotFoundException('not exists', 'friendship'),
		);

		await expect(useCase.execute(ada, 'missing')).rejects.toThrow(NotFoundException);
	});

	it('refuses somebody who is on neither side', async () => {
		const removing = useCase.execute(carol, 'friendship-uuid');

		await expect(removing).rejects.toThrow(ForbiddenException);
		await expect(removing).rejects.toMatchObject({ response: { friendship: 'not allowed' } });
		expect(friendshipRepository.delete).not.toHaveBeenCalled();
	});

	it('lets the one who asked cancel or unfriend', async () => {
		await useCase.execute(ada, 'friendship-uuid');

		expect(friendshipRepository.getOne).toHaveBeenCalledWith({ uuid: 'friendship-uuid' });
		expect(friendshipRepository.delete).toHaveBeenCalledWith(friendship);
	});

	it('lets the one who was asked unfriend', async () => {
		await useCase.execute(bob, 'friendship-uuid');

		expect(friendshipRepository.delete).toHaveBeenCalledWith(friendship);
	});
});
