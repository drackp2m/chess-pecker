import { mock } from 'vitest-mock-extended';

import { User } from '../../user/user.entity';
import { GameInvitation } from '../game-invitation.entity';
import { GameInvitationRepository } from '../game-invitation.repository';

import { ListGameInvitationsUseCase } from './list-game-invitations.use-case';

describe('ListGameInvitationsUseCase', () => {
	const repository = mock<GameInvitationRepository>();
	const useCase = new ListGameInvitationsUseCase(repository);
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });

	it('splits the pending ones by who sent them', async () => {
		const base = { timeControl: '600', startFen: 'fen' };

		repository.getManyPendingOf.mockResolvedValue([
			new GameInvitation({ ...base, uuid: 'to-ada', inviter: bob, invitee: ada }),
			new GameInvitation({ ...base, uuid: 'to-bob', inviter: ada, invitee: bob }),
		]);

		const { received, sent } = await useCase.execute(ada);

		expect(repository.getManyPendingOf).toHaveBeenCalledWith('ada');
		expect(received).toMatchObject([
			{ uuid: 'to-ada', inviter: { username: 'bob' }, inviterColor: null, gameUuid: null },
		]);
		expect(sent).toMatchObject([{ uuid: 'to-bob', invitee: { username: 'bob' } }]);
	});
});
