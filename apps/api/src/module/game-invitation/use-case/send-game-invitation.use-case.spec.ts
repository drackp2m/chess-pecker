import { mock, mockReset } from 'vitest-mock-extended';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { ListFriendsUseCase } from '../../friendship/use-case/list-friends.use-case';
import { Game } from '../../game/game.entity';
import { UserNotificationType } from '../../notification/definition/user-notification-type.enum';
import { CreateNotificationsUseCase } from '../../notification/use-case/create-notifications.use-case';
import { START_FEN } from '../../sync/test/game.fixture';
import { User } from '../../user/user.entity';
import { GameInvitationStatus } from '../definition/game-invitation-status.enum';
import { GameInvitationRepository } from '../game-invitation.repository';

import { AnnounceGameInvitationUseCase } from './announce-game-invitation.use-case';
import { InvitationTerms, SendGameInvitationUseCase } from './send-game-invitation.use-case';

const TERMS: InvitationTerms = {
	inviteeUuid: 'bob',
	inviterColor: 'black',
	timeControl: '600~3',
	startFen: START_FEN,
	startPosition: null,
	rematchOf: new Game({ uuid: 'game' }),
};

describe('SendGameInvitationUseCase', () => {
	const repository = mock<GameInvitationRepository>();
	const listFriends = mock<ListFriendsUseCase>();
	const createNotifications = mock<CreateNotificationsUseCase>();
	const announce = mock<AnnounceGameInvitationUseCase>();
	const useCase = new SendGameInvitationUseCase(
		repository,
		listFriends,
		createNotifications,
		announce,
	);
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });

	beforeEach(() => {
		mockReset(repository);
		mockReset(listFriends);
		mockReset(createNotifications);
		mockReset(announce);
		listFriends.execute.mockResolvedValue([bob]);
		repository.existsPending.mockResolvedValue(false);
		repository.insert.mockImplementation((invitation) => Promise.resolve(invitation));
	});

	it('refuses somebody who is not a friend', async () => {
		listFriends.execute.mockResolvedValue([]);

		await expect(useCase.execute(ada, TERMS)).rejects.toThrow(ForbiddenException);
		expect(repository.insert).not.toHaveBeenCalled();
	});

	it('refuses a second invitation while the first has no answer', async () => {
		repository.existsPending.mockResolvedValue(true);

		const inviting = useCase.execute(ada, TERMS);

		await expect(inviting).rejects.toThrow(PreconditionFailedException);
		await expect(inviting).rejects.toMatchObject({ response: { invitation: 'already exists' } });
		expect(createNotifications.execute).not.toHaveBeenCalled();
	});

	it('keeps the invitation, tells the friend and announces it', async () => {
		const sent = await useCase.execute(ada, TERMS);
		const kept = repository.insert.mock.calls[0]?.[0];

		expect(repository.deleteExpired).toHaveBeenCalledWith('ada', 'bob');
		expect(kept).toMatchObject({
			inviter: ada,
			invitee: bob,
			inviterColor: 'black',
			timeControl: '600~3',
			startFen: START_FEN,
			status: GameInvitationStatus.Pending,
		});
		expect(sent).toMatchObject({
			uuid: kept?.uuid,
			timeControl: '600~3',
			rematchOfUuid: 'game',
			gameUuid: null,
		});
		expect(createNotifications.execute).toHaveBeenCalledWith([
			{ user: bob, type: UserNotificationType.GameInvitation, actor: ada, invitation: kept },
		]);
		expect(announce.execute).toHaveBeenCalledWith(kept);
	});
});
