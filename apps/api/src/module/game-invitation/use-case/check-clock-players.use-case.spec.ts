import { mock, mockReset } from 'vitest-mock-extended';

import { IsPlayingClockGameUseCase } from '../../live-game/use-case/is-playing-clock-game.use-case';
import { SocketGateway } from '../../socket/socket.gateway';
import { User } from '../../user/user.entity';
import { GameInvitation } from '../game-invitation.entity';

import { CheckClockPlayersUseCase } from './check-clock-players.use-case';

describe('CheckClockPlayersUseCase', () => {
	const socketGateway = mock<SocketGateway>();
	const isPlayingClockGame = mock<IsPlayingClockGameUseCase>();
	const useCase = new CheckClockPlayersUseCase(socketGateway, isPlayingClockGame);
	const invitation = new GameInvitation({
		inviter: new User({ uuid: 'ada' }),
		invitee: new User({ uuid: 'bob' }),
	});

	beforeEach(() => {
		mockReset(socketGateway);
		mockReset(isPlayingClockGame);
		socketGateway.isOnline.mockReturnValue(true);
		isPlayingClockGame.execute.mockResolvedValue(false);
	});

	it('refuses while the one awaited is away', async () => {
		socketGateway.isOnline.mockReturnValue(false);

		await expect(useCase.execute(invitation, 'inviter')).rejects.toMatchObject({
			response: { inviter: 'not online' },
		});
		expect(socketGateway.isOnline).toHaveBeenCalledWith('ada');
	});

	it.each([
		['inviter', 'ada'],
		['invitee', 'bob'],
	])('refuses while the %s plays another clock game', async (role, busy) => {
		isPlayingClockGame.execute.mockImplementation((uuid) => Promise.resolve(busy === uuid));

		await expect(useCase.execute(invitation, 'inviter')).rejects.toMatchObject({
			response: { [role]: 'already playing' },
		});
	});

	it('lets them play when both are free', async () => {
		await expect(useCase.execute(invitation, 'invitee')).resolves.toBeUndefined();
		expect(socketGateway.isOnline).toHaveBeenCalledWith('bob');
	});
});
