import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { PuzzleShare } from '../../puzzle-share/puzzle-share.entity';
import { User } from '../../user/user.entity';
import { UserNotificationType } from '../definition/user-notification-type.enum';
import { UserNotification } from '../user-notification.entity';
import { UserNotificationRepository } from '../user-notification.repository';

import { CreateNotificationsUseCase } from './create-notifications.use-case';

describe('CreateNotificationsUseCase', () => {
	let useCase: CreateNotificationsUseCase;

	const userNotificationRepository = mock<UserNotificationRepository>();
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });
	const share = new PuzzleShare({ uuid: 'share-uuid' });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				CreateNotificationsUseCase,
				{ provide: UserNotificationRepository, useValue: userNotificationRepository },
			],
		}).compile();

		useCase = module.get(CreateNotificationsUseCase);
	});

	beforeEach(() => {
		mockReset(userNotificationRepository);
		userNotificationRepository.insertMany.mockResolvedValue();
	});

	it('lets a failed write through', async () => {
		userNotificationRepository.insertMany.mockRejectedValue(new Error('connection lost'));

		await expect(
			useCase.execute([{ user: bob, type: UserNotificationType.PuzzleShareReceived }]),
		).rejects.toThrow('connection lost');
	});

	it('hands an empty batch down as it is', async () => {
		await useCase.execute([]);

		expect(userNotificationRepository.insertMany).toHaveBeenCalledWith([]);
	});

	it('writes one notice per draft, in a single batch', async () => {
		await useCase.execute([
			{ user: bob, type: UserNotificationType.PuzzleShareReceived, actor: ada, share },
			{ user: ada, type: UserNotificationType.PuzzleShareSolved },
		]);

		const written = userNotificationRepository.insertMany.mock.calls[0]?.[0] ?? [];

		expect(userNotificationRepository.insertMany).toHaveBeenCalledTimes(1);
		expect(written.every((notification) => notification instanceof UserNotification)).toBe(true);
		expect(written).toMatchObject([
			{ user: bob, type: UserNotificationType.PuzzleShareReceived, actor: ada, share },
			{ user: ada, type: UserNotificationType.PuzzleShareSolved },
		]);
	});
});
