import { mock, mockReset } from 'vitest-mock-extended';

import { LiveGamePresenceService } from '../live-game-presence.service';
import { LiveGameRefereeService } from '../live-game-referee.service';

import { AnnounceConnectionUseCase } from './announce-connection.use-case';

describe('AnnounceConnectionUseCase', () => {
	const referee = mock<LiveGameRefereeService>();
	const presence = mock<LiveGamePresenceService>();
	const useCase = new AnnounceConnectionUseCase(referee, presence);

	beforeEach(() => {
		mockReset(referee);
		mockReset(presence);
	});

	it('tells whoever is waiting for that person', async () => {
		presence.waitingFor.mockReturnValue(['game-1', 'game-2']);

		await useCase.execute('ada');

		expect(presence.waitingFor).toHaveBeenCalledWith('ada');
		expect(referee.announce.mock.calls).toEqual([[{ uuid: 'game-1' }], [{ uuid: 'game-2' }]]);
	});
});
