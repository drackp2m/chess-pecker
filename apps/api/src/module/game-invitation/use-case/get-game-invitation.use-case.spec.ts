import { mock } from 'vitest-mock-extended';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { User } from '../../user/user.entity';
import { GameInvitation } from '../game-invitation.entity';
import { GameInvitationRepository } from '../game-invitation.repository';

import { GetGameInvitationUseCase } from './get-game-invitation.use-case';

describe('GetGameInvitationUseCase', () => {
	const repository = mock<GameInvitationRepository>();
	const useCase = new GetGameInvitationUseCase(repository);
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });

	it('answers not found when it is not theirs', async () => {
		repository.getOneOf.mockRejectedValue(new NotFoundException('not exists', 'invitation'));

		await expect(useCase.execute(ada, 'to-bob')).rejects.toThrow(NotFoundException);
	});

	it('shows the invitation to one of its two people', async () => {
		repository.getOneOf.mockResolvedValue(
			new GameInvitation({
				uuid: 'to-bob',
				inviter: ada,
				invitee: bob,
				timeControl: '600',
				startFen: 'fen',
			}),
		);

		await expect(useCase.execute(ada, 'to-bob')).resolves.toMatchObject({
			uuid: 'to-bob',
			invitee: { username: 'bob' },
			gameUuid: null,
			confirmWithinMs: null,
		});
		expect(repository.getOneOf).toHaveBeenCalledWith('ada', 'to-bob');
	});
});
