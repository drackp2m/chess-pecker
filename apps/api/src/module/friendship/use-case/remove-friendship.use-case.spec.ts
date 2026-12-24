import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { User } from '../../user/user.entity';
import { FriendshipStatus } from '../definition/friendship-status.enum';
import { Friendship } from '../friendship.entity';
import { FriendshipRepository } from '../friendship.repository';

import { CloseFriendshipUseCase } from './close-friendship.use-case';
import { RemoveFriendshipUseCase } from './remove-friendship.use-case';

describe('RemoveFriendshipUseCase', () => {
	let useCase: RemoveFriendshipUseCase;

	const friendshipRepository = mock<FriendshipRepository>();
	const closeFriendshipUseCase = mock<CloseFriendshipUseCase>();
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });
	const carol = new User({ uuid: 'carol', username: 'carol' });
	const friendship = new Friendship({
		uuid: 'friendship-uuid',
		requester: ada,
		addressee: bob,
		status: FriendshipStatus.Accepted,
	});

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				RemoveFriendshipUseCase,
				{ provide: FriendshipRepository, useValue: friendshipRepository },
				{ provide: CloseFriendshipUseCase, useValue: closeFriendshipUseCase },
			],
		}).compile();

		useCase = module.get(RemoveFriendshipUseCase);
	});

	beforeEach(() => {
		mockReset(friendshipRepository);
		mockReset(closeFriendshipUseCase);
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
		expect(closeFriendshipUseCase.execute).not.toHaveBeenCalled();
	});

	it.each([FriendshipStatus.Declined, FriendshipStatus.Cancelled, FriendshipStatus.Ended])(
		'answers not found for one already %s',
		async (status) => {
			friendshipRepository.getOne.mockResolvedValue(
				new Friendship({ requester: ada, addressee: bob, status }),
			);

			await expect(useCase.execute(ada, 'friendship-uuid')).rejects.toThrow(NotFoundException);
			expect(closeFriendshipUseCase.execute).not.toHaveBeenCalled();
		},
	);

	it('lets the one who asked cancel or unfriend', async () => {
		await useCase.execute(ada, 'friendship-uuid');

		expect(friendshipRepository.getOne).toHaveBeenCalledWith({ uuid: 'friendship-uuid' });
		expect(closeFriendshipUseCase.execute).toHaveBeenCalledWith(friendship);
	});

	it('lets the one who was asked unfriend', async () => {
		await useCase.execute(bob, 'friendship-uuid');

		expect(closeFriendshipUseCase.execute).toHaveBeenCalledWith(friendship);
	});
});
