import { mock, mockReset } from 'vitest-mock-extended';

import { AppBroadcast } from '../../socket/definition/socket-server.type';
import { SocketGateway } from '../../socket/socket.gateway';
import { User } from '../../user/user.entity';
import { GameInvitation } from '../game-invitation.entity';

import { AnnounceGameInvitationUseCase } from './announce-game-invitation.use-case';

describe('AnnounceGameInvitationUseCase', () => {
	const socketGateway = mock<SocketGateway>();
	const broadcast = mock<AppBroadcast>();
	const useCase = new AnnounceGameInvitationUseCase(socketGateway);
	const invitation = new GameInvitation({
		inviter: new User({ uuid: 'ada' }),
		invitee: new User({ uuid: 'bob' }),
	});

	beforeEach(() => {
		mockReset(socketGateway);
		mockReset(broadcast);
		socketGateway.toUser.mockReturnValue(broadcast);
	});

	it('does not fail when the socket does', () => {
		socketGateway.toUser.mockImplementation(() => {
			throw new Error('server not ready');
		});

		expect(() => {
			useCase.execute(invitation);
		}).not.toThrow();
	});

	it('tells both of them that their invitations have changed', () => {
		useCase.execute(invitation);

		expect(socketGateway.toUser.mock.calls).toEqual([['ada'], ['bob']]);
		expect(broadcast.emit.mock.calls).toEqual([
			['game-invitation:changed'],
			['game-invitation:changed'],
		]);
	});
});
