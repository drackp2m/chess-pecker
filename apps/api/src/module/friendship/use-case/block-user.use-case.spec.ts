import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { User } from '../../user/user.entity';
import { UserRepository } from '../../user/user.repository';
import { Friendship } from '../friendship.entity';
import { FriendshipRepository } from '../friendship.repository';
import { UserBlock } from '../user-block.entity';
import { UserBlockRepository } from '../user-block.repository';

import { BlockUserUseCase } from './block-user.use-case';
import { CloseFriendshipUseCase } from './close-friendship.use-case';

describe('BlockUserUseCase', () => {
	let useCase: BlockUserUseCase;

	const userBlockRepository = mock<UserBlockRepository>();
	const userRepository = mock<UserRepository>();
	const friendshipRepository = mock<FriendshipRepository>();
	const closeFriendshipUseCase = mock<CloseFriendshipUseCase>();
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				BlockUserUseCase,
				{ provide: UserBlockRepository, useValue: userBlockRepository },
				{ provide: UserRepository, useValue: userRepository },
				{ provide: FriendshipRepository, useValue: friendshipRepository },
				{ provide: CloseFriendshipUseCase, useValue: closeFriendshipUseCase },
			],
		}).compile();

		useCase = module.get(BlockUserUseCase);
	});

	beforeEach(() => {
		mockReset(userBlockRepository);
		mockReset(userRepository);
		mockReset(friendshipRepository);
		mockReset(closeFriendshipUseCase);
		userRepository.getOne.mockResolvedValue(bob);
		userBlockRepository.getMany.mockResolvedValue([]);
		userBlockRepository.insert.mockImplementation((block) => Promise.resolve(block));
		friendshipRepository.getActiveBetween.mockResolvedValue(undefined);
	});

	it('lets the not found through for a username nobody has', async () => {
		userRepository.getOne.mockRejectedValue(new NotFoundException('not exists', 'user'));

		await expect(useCase.execute(ada, { username: 'nobody' })).rejects.toThrow(NotFoundException);
	});

	it('refuses to block yourself', async () => {
		userRepository.getOne.mockResolvedValue(ada);

		const blocking = useCase.execute(ada, { username: 'ada' });

		await expect(blocking).rejects.toThrow(PreconditionFailedException);
		await expect(blocking).rejects.toMatchObject({ response: { username: 'cannot be yourself' } });
	});

	it('refuses to block somebody twice', async () => {
		userBlockRepository.getMany.mockResolvedValue([new UserBlock({ blocker: ada, blocked: bob })]);

		const blocking = useCase.execute(ada, { username: 'bob' });

		await expect(blocking).rejects.toMatchObject({ response: { block: 'already exists' } });
		expect(userBlockRepository.getMany).toHaveBeenCalledWith({ blocker: 'ada', blocked: 'bob' });
		expect(userBlockRepository.insert).not.toHaveBeenCalled();
	});

	it('breaks the friendship or the request there was between them', async () => {
		const friendship = new Friendship({ requester: bob, addressee: ada });

		friendshipRepository.getActiveBetween.mockResolvedValue(friendship);

		await useCase.execute(ada, { username: 'bob' });

		expect(friendshipRepository.getActiveBetween).toHaveBeenCalledWith('ada', 'bob');
		expect(closeFriendshipUseCase.execute).toHaveBeenCalledWith(friendship);
	});

	it('blocks somebody the caller had nothing with', async () => {
		const block = await useCase.execute(ada, { username: 'bob' });

		expect(closeFriendshipUseCase.execute).not.toHaveBeenCalled();
		expect(block).toBeInstanceOf(UserBlock);
		expect(block).toMatchObject({ blocker: ada, blocked: bob });
		expect(userBlockRepository.insert).toHaveBeenCalledWith(block);
	});
});
