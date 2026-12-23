import type { GameInvitation as GameInvitationResponse } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { ListFriendsUseCase } from '../../friendship/use-case/list-friends.use-case';
import { UserNotificationType } from '../../notification/definition/user-notification-type.enum';
import { CreateNotificationsUseCase } from '../../notification/use-case/create-notifications.use-case';
import { User } from '../../user/user.entity';
import { GameInvitationStatus } from '../definition/game-invitation-status.enum';
import { GameInvitation } from '../game-invitation.entity';
import { buildFriendGame } from '../util/friend-game.util';
import { presentInvitation } from '../util/game-invitation.util';
import { lockPendingInvitation } from '../util/lock-pending-invitation.util';

import { AnnounceGameInvitationUseCase } from './announce-game-invitation.use-case';

@Injectable()
export class AcceptGameInvitationUseCase {
	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(ListFriendsUseCase)
		private readonly listFriendsUseCase: ListFriendsUseCase,
		@Inject(CreateNotificationsUseCase)
		private readonly createNotificationsUseCase: CreateNotificationsUseCase,
		@Inject(AnnounceGameInvitationUseCase)
		private readonly announceGameInvitationUseCase: AnnounceGameInvitationUseCase,
	) {}

	async execute(user: User, uuid: string): Promise<GameInvitationResponse> {
		const invitation = await this.startGame(user, uuid);

		await this.createNotificationsUseCase.execute([
			{
				user: invitation.inviter,
				type: UserNotificationType.GameInvitationAccepted,
				actor: invitation.invitee,
				invitation,
			},
		]);
		this.announceGameInvitationUseCase.execute(invitation);

		return presentInvitation(invitation);
	}

	private async startGame(user: User, uuid: string): Promise<GameInvitation> {
		const friends = await this.listFriendsUseCase.execute(user);

		return this.entityManager.transactional(async (entityManager) => {
			const invitation = await lockPendingInvitation(entityManager, uuid, 'invitee', user);

			if (!friends.some((friend) => friend.uuid === invitation.inviter.uuid)) {
				throw new ForbiddenException('not a friend', 'invitation');
			}

			const game = buildFriendGame(invitation);

			entityManager.persist(game);
			invitation.game = game;
			invitation.status = GameInvitationStatus.Accepted;

			return invitation;
		});
	}
}
