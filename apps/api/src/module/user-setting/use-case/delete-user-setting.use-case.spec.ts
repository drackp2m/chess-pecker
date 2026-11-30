import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { User } from '../../user/user.entity';
import { UserSettingRepository } from '../user-setting.repository';

import { DeleteUserSettingUseCase } from './delete-user-setting.use-case';

describe('DeleteUserSettingUseCase', () => {
	let useCase: DeleteUserSettingUseCase;

	const userSettingRepository = mock<UserSettingRepository>();
	const user = new User({ uuid: 'user-uuid', username: 'drackp2m' });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				DeleteUserSettingUseCase,
				{ provide: UserSettingRepository, useValue: userSettingRepository },
			],
		}).compile();

		useCase = module.get(DeleteUserSettingUseCase);
	});

	beforeEach(() => {
		mockReset(userSettingRepository);
		userSettingRepository.deleteMany.mockResolvedValue();
	});

	it('lets a failed delete through', async () => {
		userSettingRepository.deleteMany.mockRejectedValue(new Error('connection lost'));

		await expect(useCase.execute(user, 'theme')).rejects.toThrow('connection lost');
	});

	it("deletes only the caller's row for that key", async () => {
		await expect(useCase.execute(user, 'theme')).resolves.toBeUndefined();

		expect(userSettingRepository.deleteMany).toHaveBeenCalledWith({
			user: 'user-uuid',
			key: 'theme',
		});
	});
});
