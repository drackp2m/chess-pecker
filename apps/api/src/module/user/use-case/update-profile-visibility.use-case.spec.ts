import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { User } from '../user.entity';
import { UserRepository } from '../user.repository';

import { UpdateProfileVisibilityUseCase } from './update-profile-visibility.use-case';

describe('UpdateProfileVisibilityUseCase', () => {
	let useCase: UpdateProfileVisibilityUseCase;

	const userRepository = mock<UserRepository>();
	const user = new User({ uuid: 'user-uuid', username: 'drackp2m' });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				UpdateProfileVisibilityUseCase,
				{ provide: UserRepository, useValue: userRepository },
			],
		}).compile();

		useCase = module.get(UpdateProfileVisibilityUseCase);
	});

	beforeEach(() => {
		mockReset(userRepository);
	});

	it('lets the not found through when the account is gone', async () => {
		userRepository.updateVisibility.mockRejectedValue(new NotFoundException('not exists', 'user'));

		await expect(useCase.execute(user, { gameVisibility: 'nobody' })).rejects.toThrow(
			NotFoundException,
		);
	});

	it('stores what changed and answers with both settings, and nothing else', async () => {
		userRepository.updateVisibility.mockResolvedValue(
			new User({ uuid: 'user-uuid', gameVisibility: 'nobody', positionVisibility: 'friends' }),
		);

		expect(await useCase.execute(user, { gameVisibility: 'nobody' })).toStrictEqual({
			gameVisibility: 'nobody',
			positionVisibility: 'friends',
		});
		expect(userRepository.updateVisibility).toHaveBeenCalledWith('user-uuid', {
			gameVisibility: 'nobody',
		});
	});
});
