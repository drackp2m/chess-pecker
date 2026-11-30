import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { Avatar, User } from '../user.entity';
import { UserRepository } from '../user.repository';

import { UpdateAvatarUseCase } from './update-avatar.use-case';

describe('UpdateAvatarUseCase', () => {
	let useCase: UpdateAvatarUseCase;

	const userRepository = mock<UserRepository>();
	const user = new User({ uuid: 'user-uuid', username: 'drackp2m' });
	const request = { piece: 'knight', color: 'ivory', background: 'ink' } as const;

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [UpdateAvatarUseCase, { provide: UserRepository, useValue: userRepository }],
		}).compile();

		useCase = module.get(UpdateAvatarUseCase);
	});

	beforeEach(() => {
		mockReset(userRepository);
	});

	it('lets the not found through when the account is gone', async () => {
		userRepository.updateAvatar.mockRejectedValue(new NotFoundException('not exists', 'user'));

		await expect(useCase.execute(user, request)).rejects.toThrow(NotFoundException);
	});

	it('stores the avatar on the account and answers with it', async () => {
		userRepository.updateAvatar.mockResolvedValue();

		expect(await useCase.execute(user, request)).toStrictEqual(request);
		expect(userRepository.updateAvatar).toHaveBeenCalledWith('user-uuid', new Avatar(request));
	});
});
