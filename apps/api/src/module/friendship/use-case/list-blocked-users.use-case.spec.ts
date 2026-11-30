import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { User } from '../../user/user.entity';
import { UserBlock } from '../user-block.entity';
import { UserBlockRepository } from '../user-block.repository';

import { ListBlockedUsersUseCase } from './list-blocked-users.use-case';

describe('ListBlockedUsersUseCase', () => {
	let useCase: ListBlockedUsersUseCase;

	const userBlockRepository = mock<UserBlockRepository>();
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				ListBlockedUsersUseCase,
				{ provide: UserBlockRepository, useValue: userBlockRepository },
			],
		}).compile();

		useCase = module.get(ListBlockedUsersUseCase);
	});

	beforeEach(() => {
		mockReset(userBlockRepository);
	});

	it('answers nothing for a user who never blocked anybody', async () => {
		userBlockRepository.getMany.mockResolvedValue([]);

		expect(await useCase.execute(ada)).toStrictEqual([]);
	});

	it('answers the blocks the caller made, with whom each one is against', async () => {
		const block = new UserBlock({ blocker: ada, blocked: bob });

		userBlockRepository.getMany.mockResolvedValue([block]);

		expect(await useCase.execute(ada)).toStrictEqual([block]);
		expect(userBlockRepository.getMany).toHaveBeenCalledWith(
			{ blocker: 'ada' },
			{ populate: ['blocked'] },
		);
	});
});
