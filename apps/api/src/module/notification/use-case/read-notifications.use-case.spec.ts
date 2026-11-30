import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { User } from '../../user/user.entity';
import { UserNotificationRepository } from '../user-notification.repository';

import { ReadNotificationsUseCase } from './read-notifications.use-case';

const NOW = new Date('2026-08-18T10:00:00.000Z');

describe('ReadNotificationsUseCase', () => {
	let useCase: ReadNotificationsUseCase;

	const userNotificationRepository = mock<UserNotificationRepository>();
	const bob = new User({ uuid: 'bob', username: 'bob' });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				ReadNotificationsUseCase,
				{ provide: UserNotificationRepository, useValue: userNotificationRepository },
			],
		}).compile();

		useCase = module.get(ReadNotificationsUseCase);
	});

	beforeEach(() => {
		mockReset(userNotificationRepository);
		userNotificationRepository.markRead.mockResolvedValue();
		vi.useFakeTimers();
		vi.setSystemTime(NOW);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('lets a failed write through', async () => {
		userNotificationRepository.markRead.mockRejectedValue(new Error('connection lost'));

		await expect(useCase.execute(bob, { uuids: ['notice-uuid'] })).rejects.toThrow(
			'connection lost',
		);
	});

	it("marks the notices given as the caller's, read at the server clock", async () => {
		await useCase.execute(bob, { uuids: ['one', 'two'] });

		expect(userNotificationRepository.markRead).toHaveBeenCalledWith('bob', ['one', 'two'], NOW);
	});
});
