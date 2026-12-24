import { Logger } from '@nestjs/common';
import { mock, mockReset } from 'vitest-mock-extended';

import { Game } from '../../game/game.entity';
import { UserNotificationType } from '../../notification/definition/user-notification-type.enum';
import { CreateNotificationsUseCase } from '../../notification/use-case/create-notifications.use-case';
import { User } from '../../user/user.entity';

import { NotifyGameOverUseCase } from './notify-game-over.use-case';

describe('NotifyGameOverUseCase', () => {
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });
	const game = new Game({ uuid: 'game-1', white: ada, black: bob });
	const type = UserNotificationType.GameOver;
	const createNotifications = mock<CreateNotificationsUseCase>();
	const useCase = new NotifyGameOverUseCase(createNotifications);

	beforeEach(() => {
		mockReset(createNotifications);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('does not spoil the end of the game when the notices cannot be written', async () => {
		const logged = vi.spyOn(Logger, 'error').mockImplementation(() => undefined);

		createNotifications.execute.mockRejectedValue(new Error('connection lost'));

		await expect(useCase.execute(game, [])).resolves.toBeUndefined();
		expect(logged).toHaveBeenCalled();
	});

	it('names nobody when the account of the rival is gone', async () => {
		await useCase.execute(new Game({ uuid: 'game-1', white: ada, black: null }), []);

		const drafts = createNotifications.execute.mock.calls[0]?.[0] ?? [];

		expect(drafts).toHaveLength(1);
		expect(drafts[0]).not.toHaveProperty('actor');
	});

	it('tells both who the rival was, already read for whoever saw it end', async () => {
		await useCase.execute(game, ['ada']);

		expect(createNotifications.execute).toHaveBeenCalledExactlyOnceWith([
			{ user: ada, type, game, actor: bob, readAt: expect.any(Date) as unknown },
			{ user: bob, type, game, actor: ada },
		]);
	});
});
