import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { Avatar, User } from '../user.entity';
import { UserRepository } from '../user.repository';

import { GetUserProfileUseCase } from './get-user-profile.use-case';

describe('GetUserProfileUseCase', () => {
	let useCase: GetUserProfileUseCase;

	const userRepository = mock<UserRepository>();
	const avatar = { piece: 'king', color: 'blue', background: 'ivory' } as const;

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [GetUserProfileUseCase, { provide: UserRepository, useValue: userRepository }],
		}).compile();

		useCase = module.get(GetUserProfileUseCase);
	});

	beforeEach(() => {
		mockReset(userRepository);
	});

	it('lets the not found through when nobody is called that', async () => {
		userRepository.getOne.mockRejectedValue(new NotFoundException('not exists', 'user'));

		await expect(useCase.execute('missing')).rejects.toThrow(NotFoundException);
	});

	it('answers with what is public of the account, and nothing else', async () => {
		userRepository.getOne.mockResolvedValue(
			new User({
				uuid: 'ada',
				username: 'ada',
				password: 'hash',
				email: 'ada@example.com',
				avatar: new Avatar(avatar),
			}),
		);

		expect(await useCase.execute('ada')).toStrictEqual({ uuid: 'ada', username: 'ada', avatar });
		expect(userRepository.getOne).toHaveBeenCalledWith({ username: 'ada' });
	});
});
