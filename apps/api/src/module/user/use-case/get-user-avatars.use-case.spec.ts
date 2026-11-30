import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { Avatar, User } from '../user.entity';
import { UserRepository } from '../user.repository';

import { GetUserAvatarsUseCase } from './get-user-avatars.use-case';

describe('GetUserAvatarsUseCase', () => {
	let useCase: GetUserAvatarsUseCase;

	const userRepository = mock<UserRepository>();
	const avatar = { piece: 'king', color: 'blue', background: 'ivory' } as const;

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [GetUserAvatarsUseCase, { provide: UserRepository, useValue: userRepository }],
		}).compile();

		useCase = module.get(GetUserAvatarsUseCase);
	});

	beforeEach(() => {
		mockReset(userRepository);
		userRepository.getMany.mockResolvedValue([]);
	});

	it('asks for each account once, however many times it is named', async () => {
		await useCase.execute({ uuids: ['ada', 'bob', 'ada'] });

		expect(userRepository.getMany).toHaveBeenCalledWith({ uuid: { $in: ['ada', 'bob'] } });
	});

	it('answers an account that never chose one with no avatar', async () => {
		userRepository.getMany.mockResolvedValue([new User({ uuid: 'ada', username: 'ada' })]);

		expect(await useCase.execute({ uuids: ['ada'] })).toStrictEqual([
			{ uuid: 'ada', avatar: null },
		]);
	});

	it('answers each account found with its avatar, and leaves out the rest', async () => {
		userRepository.getMany.mockResolvedValue([
			new User({ uuid: 'ada', username: 'ada', avatar: new Avatar(avatar) }),
		]);

		expect(await useCase.execute({ uuids: ['ada', 'missing'] })).toStrictEqual([
			{ uuid: 'ada', avatar },
		]);
	});
});
