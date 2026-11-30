import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { User } from '../../user/user.entity';
import { UserBlock } from '../user-block.entity';
import { UserBlockRepository } from '../user-block.repository';

import { UnblockUserUseCase } from './unblock-user.use-case';

describe('UnblockUserUseCase', () => {
	let useCase: UnblockUserUseCase;

	const userBlockRepository = mock<UserBlockRepository>();
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });
	const block = new UserBlock({ uuid: 'block-uuid', blocker: ada, blocked: bob });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				UnblockUserUseCase,
				{ provide: UserBlockRepository, useValue: userBlockRepository },
			],
		}).compile();

		useCase = module.get(UnblockUserUseCase);
	});

	beforeEach(() => {
		mockReset(userBlockRepository);
		userBlockRepository.getOne.mockResolvedValue(block);
	});

	it('lets the not found through for a block that does not exist', async () => {
		userBlockRepository.getOne.mockRejectedValue(new NotFoundException('not exists', 'userblock'));

		await expect(useCase.execute(ada, 'missing')).rejects.toThrow(NotFoundException);
	});

	it('refuses a block lifted by anybody but whoever made it, the blocked one included', async () => {
		const unblocking = useCase.execute(bob, 'block-uuid');

		await expect(unblocking).rejects.toThrow(ForbiddenException);
		await expect(unblocking).rejects.toMatchObject({ response: { block: 'not allowed' } });
		expect(userBlockRepository.delete).not.toHaveBeenCalled();
	});

	it('lifts the block for whoever made it', async () => {
		await useCase.execute(ada, 'block-uuid');

		expect(userBlockRepository.getOne).toHaveBeenCalledWith({ uuid: 'block-uuid' });
		expect(userBlockRepository.delete).toHaveBeenCalledWith(block);
	});
});
