import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { Game } from '../../game/game.entity';
import { GameInvitation } from '../../game-invitation/game-invitation.entity';
import { PuzzleShare } from '../../puzzle-share/puzzle-share.entity';
import { User } from '../../user/user.entity';
import { UserNotificationType } from '../definition/user-notification-type.enum';
import { UserNotification } from '../user-notification.entity';
import { UserNotificationRepository } from '../user-notification.repository';

import { ListNotificationsUseCase } from './list-notifications.use-case';

const CREATED = new Date('2026-08-18T09:00:00.000Z');
const READ = new Date('2026-08-18T10:00:00.000Z');

describe('ListNotificationsUseCase', () => {
	let useCase: ListNotificationsUseCase;

	const userNotificationRepository = mock<UserNotificationRepository>();
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				ListNotificationsUseCase,
				{ provide: UserNotificationRepository, useValue: userNotificationRepository },
			],
		}).compile();

		useCase = module.get(ListNotificationsUseCase);
	});

	beforeEach(() => {
		mockReset(userNotificationRepository);
		userNotificationRepository.getMany.mockResolvedValue([]);
	});

	it("asks for the caller's notices, newest first and with who caused them", async () => {
		await useCase.execute(bob, {});

		expect(userNotificationRepository.getMany).toHaveBeenCalledWith(
			{ user: 'bob' },
			expect.objectContaining({
				populate: ['actor', 'share', 'invitation', 'game'],
				orderBy: { createdAt: 'desc', uuid: 'desc' },
			}),
		);
	});

	it('serves fifty at most unless told otherwise', async () => {
		await useCase.execute(bob, {});

		expect(userNotificationRepository.getMany).toHaveBeenCalledWith(
			expect.anything(),
			expect.objectContaining({ limit: 50 }),
		);
	});

	it('takes the limit it is given', async () => {
		await useCase.execute(bob, { limit: 5 });

		expect(userNotificationRepository.getMany).toHaveBeenCalledWith(
			expect.anything(),
			expect.objectContaining({ limit: 5 }),
		);
	});

	it('presents a notice the database hands back without actor, share or reading as unread', async () => {
		const notice = new UserNotification({
			uuid: 'notice-uuid',
			user: bob,
			type: UserNotificationType.PuzzleShareSolved,
			createdAt: CREATED,
		});

		Object.assign(notice, { actor: null, share: null, invitation: null, game: null, readAt: null });
		userNotificationRepository.getMany.mockResolvedValue([notice]);

		expect(await useCase.execute(bob, {})).toStrictEqual([
			{
				uuid: 'notice-uuid',
				type: UserNotificationType.PuzzleShareSolved,
				actor: null,
				shareUuid: null,
				gameUuid: null,
				ending: null,
				readAt: null,
				createdAt: CREATED.toISOString(),
			},
		]);
	});

	it('presents who caused a notice, the challenge it is about and when it was read', async () => {
		userNotificationRepository.getMany.mockResolvedValue([
			new UserNotification({
				uuid: 'notice-uuid',
				user: bob,
				type: UserNotificationType.PuzzleShareReceived,
				actor: ada,
				share: new PuzzleShare({ uuid: 'share-uuid' }),
				readAt: READ,
				createdAt: CREATED,
			}),
		]);

		expect(await useCase.execute(bob, {})).toStrictEqual([
			{
				uuid: 'notice-uuid',
				type: UserNotificationType.PuzzleShareReceived,
				actor: { uuid: 'ada', username: 'ada' },
				shareUuid: 'share-uuid',
				gameUuid: null,
				ending: null,
				readAt: READ.toISOString(),
				createdAt: CREATED.toISOString(),
			},
		]);
	});

	it('names the game an accepted invitation started, and none while it has no answer', async () => {
		const invited = (invitation: GameInvitation): UserNotification =>
			new UserNotification({ user: bob, type: UserNotificationType.GameInvitation, invitation });

		userNotificationRepository.getMany.mockResolvedValue([
			invited(new GameInvitation({ game: new Game({ uuid: 'game-uuid' }) })),
			invited(new GameInvitation({ game: null })),
		]);

		const listed = await useCase.execute(bob, {});

		expect(listed.map(({ gameUuid }) => gameUuid)).toStrictEqual(['game-uuid', null]);
	});

	it('names the game that is over and how it ended for whoever is told', async () => {
		const game = new Game({
			uuid: 'game-uuid',
			white: ada,
			black: bob,
			result: '0-1',
			termination: 'resignation',
		});

		userNotificationRepository.getMany.mockResolvedValue([
			new UserNotification({ user: bob, type: UserNotificationType.GameOver, actor: ada, game }),
		]);

		expect(await useCase.execute(bob, {})).toMatchObject([
			{ gameUuid: 'game-uuid', ending: { outcome: 'won', termination: 'resignation' } },
		]);
	});
});
