import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { User } from '../../user/user.entity';
import { UserSetting } from '../user-setting.entity';
import { UserSettingRepository } from '../user-setting.repository';

import { GetUserSettingsUseCase } from './get-user-settings.use-case';

describe('GetUserSettingsUseCase', () => {
	let useCase: GetUserSettingsUseCase;

	const userSettingRepository = mock<UserSettingRepository>();
	const user = new User({ uuid: 'user-uuid', username: 'drackp2m' });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				GetUserSettingsUseCase,
				{ provide: UserSettingRepository, useValue: userSettingRepository },
			],
		}).compile();

		useCase = module.get(GetUserSettingsUseCase);
	});

	beforeEach(() => {
		mockReset(userSettingRepository);
	});

	it('answers nothing for a user who never changed a setting', async () => {
		userSettingRepository.getMany.mockResolvedValue([]);

		expect(await useCase.execute(user)).toStrictEqual([]);
	});

	it("answers the caller's rows as they are stored", async () => {
		const theme = new UserSetting({ user, key: 'theme', value: { value: 'dark' } });

		userSettingRepository.getMany.mockResolvedValue([theme]);

		expect(await useCase.execute(user)).toStrictEqual([theme]);
		expect(userSettingRepository.getMany).toHaveBeenCalledWith({ user: 'user-uuid' });
	});
});
