import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { PuzzleShare } from '../../puzzle-share/puzzle-share.entity';
import { AppBroadcast } from '../../socket/definition/socket-server.type';
import { SocketGateway } from '../../socket/socket.gateway';
import { User } from '../../user/user.entity';
import { UserNotificationType } from '../definition/user-notification-type.enum';
import { UserNotification } from '../user-notification.entity';
import { UserNotificationRepository } from '../user-notification.repository';

import { CreateNotificationsUseCase } from './create-notifications.use-case';

describe('CreateNotificationsUseCase', () => {
	let useCase: CreateNotificationsUseCase;

	const userNotificationRepository = mock<UserNotificationRepository>();
	const socketGateway = mock<SocketGateway>();
	const broadcast = mock<AppBroadcast>();
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });
	const share = new PuzzleShare({ uuid: 'share-uuid' });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				CreateNotificationsUseCase,
				{ provide: UserNotificationRepository, useValue: userNotificationRepository },
				{ provide: SocketGateway, useValue: socketGateway },
			],
		}).compile();

		useCase = module.get(CreateNotificationsUseCase);
	});

	beforeEach(() => {
		mockReset(userNotificationRepository);
		mockReset(socketGateway);
		mockReset(broadcast);
		userNotificationRepository.insertMany.mockResolvedValue();
		socketGateway.toUser.mockReturnValue(broadcast);
	});

	it('lets a failed write through, announcing nothing', async () => {
		userNotificationRepository.insertMany.mockRejectedValue(new Error('connection lost'));

		await expect(
			useCase.execute([{ user: bob, type: UserNotificationType.PuzzleShareReceived }]),
		).rejects.toThrow('connection lost');
		expect(socketGateway.toUser).not.toHaveBeenCalled();
	});

	it('hands an empty batch down as it is, announcing nothing', async () => {
		await useCase.execute([]);

		expect(userNotificationRepository.insertMany).toHaveBeenCalledWith([]);
		expect(socketGateway.toUser).not.toHaveBeenCalled();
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

	it('keeps the write when announcing one of them fails', async () => {
		socketGateway.toUser.mockImplementationOnce(() => {
			throw new Error('server not ready');
		});

		await expect(
			useCase.execute([
				{ user: bob, type: UserNotificationType.PuzzleShareReceived },
				{ user: ada, type: UserNotificationType.PuzzleShareSolved },
			]),
		).resolves.toBeUndefined();
		expect(socketGateway.toUser).toHaveBeenNthCalledWith(2, 'ada');
		expect(broadcast.emit).toHaveBeenCalledTimes(1);
	});

	it('announces each notice to its own recipient once written', async () => {
		await useCase.execute([
			{ user: bob, type: UserNotificationType.PuzzleShareReceived, actor: ada, share },
			{ user: ada, type: UserNotificationType.PuzzleShareSolved },
		]);

		const written = userNotificationRepository.insertMany.mock.calls[0]?.[0] ?? [];

		expect(socketGateway.toUser.mock.calls).toEqual([['bob'], ['ada']]);
		expect(broadcast.emit.mock.calls).toEqual([
			[
				'notification:new',
				{
					uuid: written[0]?.uuid,
					type: 'puzzle-share-received',
					actor: { uuid: 'ada', username: 'ada' },
					shareUuid: 'share-uuid',
					gameUuid: null,
					ending: null,
					readAt: null,
					createdAt: written[0]?.createdAt.toISOString(),
				},
			],
			[
				'notification:new',
				{
					uuid: written[1]?.uuid,
					type: 'puzzle-share-solved',
					actor: null,
					shareUuid: null,
					gameUuid: null,
					ending: null,
					readAt: null,
					createdAt: written[1]?.createdAt.toISOString(),
				},
			],
		]);
	});
});
