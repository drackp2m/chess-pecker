import { mock, mockReset } from 'vitest-mock-extended';

import { LiveGamePresenceService } from '../live-game-presence.service';
import { LiveGameRefereeService } from '../live-game-referee.service';

import { AnnounceDisconnectionUseCase } from './announce-disconnection.use-case';

describe('AnnounceDisconnectionUseCase', () => {
	const referee = mock<LiveGameRefereeService>();
	const presence = mock<LiveGamePresenceService>();
	const useCase = new AnnounceDisconnectionUseCase(referee, presence);

	beforeEach(() => {
		mockReset(referee);
		mockReset(presence);
	});

	it('tells once each game left and each one where that person was missing', async () => {
		presence.leaveAll.mockReturnValue(['game-1']);
		presence.waitingFor.mockReturnValue(['game-1', 'game-2']);

		await useCase.execute('ada', 'socket-1');

		expect(presence.leaveAll).toHaveBeenCalledWith('socket-1');
		expect(referee.announce.mock.calls).toEqual([[{ uuid: 'game-1' }], [{ uuid: 'game-2' }]]);
	});
});
