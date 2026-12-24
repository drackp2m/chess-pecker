import { mock, mockReset } from 'vitest-mock-extended';

import { LiveGamePresenceService } from '../live-game-presence.service';
import { LiveGameRefereeService } from '../live-game-referee.service';

import { LeaveLiveGameUseCase } from './leave-live-game.use-case';

describe('LeaveLiveGameUseCase', () => {
	const referee = mock<LiveGameRefereeService>();
	const presence = mock<LiveGamePresenceService>();
	const useCase = new LeaveLiveGameUseCase(referee, presence);

	beforeEach(() => {
		mockReset(referee);
		mockReset(presence);
	});

	it('says nothing while another tab is still in the game', async () => {
		presence.leave.mockReturnValue(false);

		await useCase.execute('socket-1', 'game-1');

		expect(presence.leave).toHaveBeenCalledWith('game-1', 'socket-1');
		expect(referee.announce).not.toHaveBeenCalled();
	});

	it('announces that somebody left', async () => {
		presence.leave.mockReturnValue(true);

		await useCase.execute('socket-1', 'game-1');

		expect(referee.announce).toHaveBeenCalledWith({ uuid: 'game-1' });
	});
});
