import { parseTimeControl } from '@chesspecker/api-definitions';
import type { GameInvitation as GameInvitationResponse } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { ListFriendsUseCase } from '../../friendship/use-case/list-friends.use-case';
import { LiveGameRefereeService } from '../../live-game/live-game-referee.service';
import { UserNotificationType } from '../../notification/definition/user-notification-type.enum';
import { CreateNotificationsUseCase } from '../../notification/use-case/create-notifications.use-case';
import { User } from '../../user/user.entity';
import { GameInvitationStatus } from '../definition/game-invitation-status.enum';
import { GameInvitation } from '../game-invitation.entity';
import { startFriendGame } from '../util/friend-game.util';
import { presentInvitation } from '../util/game-invitation.util';
import { lockPendingInvitation } from '../util/lock-pending-invitation.util';

import { AnnounceGameInvitationUseCase } from './announce-game-invitation.use-case';
import { CheckClockPlayersUseCase } from './check-clock-players.use-case';

@Injectable()
export class AcceptGameInvitationUseCase {
	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(ListFriendsUseCase)
		private readonly listFriendsUseCase: ListFriendsUseCase,
		@Inject(CreateNotificationsUseCase)
		private readonly createNotificationsUseCase: CreateNotificationsUseCase,
		@Inject(CheckClockPlayersUseCase)
		private readonly checkClockPlayersUseCase: CheckClockPlayersUseCase,
		@Inject(LiveGameRefereeService)
		private readonly liveGameRefereeService: LiveGameRefereeService,
		@Inject(AnnounceGameInvitationUseCase)
		private readonly announceGameInvitationUseCase: AnnounceGameInvitationUseCase,
	) {}

	async execute(user: User, uuid: string): Promise<GameInvitationResponse> {
		const invitation = await this.answer(user, uuid);

		if (GameInvitationStatus.Accepted === invitation.status) {
			await this.liveGameRefereeService.settle({ uuid: invitation.game?.uuid ?? '' });
			await this.notifyInviter(invitation);
		}

		this.announceGameInvitationUseCase.execute(invitation);

		return presentInvitation(invitation);
	}

	private async answer(user: User, uuid: string): Promise<GameInvitation> {
		const friends = await this.listFriendsUseCase.execute(user);

		return this.entityManager.transactional(async (entityManager) => {
			const invitation = await lockPendingInvitation(entityManager, uuid, ['invitee'], user);

			if (!friends.some((friend) => friend.uuid === invitation.inviter.uuid)) {
				throw new ForbiddenException('not a friend', 'invitation');
			}

			if ('clock' === parseTimeControl(invitation.timeControl)?.kind) {
				await this.checkClockPlayersUseCase.execute(invitation, 'inviter');
				invitation.readyAt = new Date();
			} else {
				startFriendGame(entityManager, invitation);
			}

			return invitation;
		});
	}

	private async notifyInviter(invitation: GameInvitation): Promise<void> {
		await this.createNotificationsUseCase.execute([
			{
				user: invitation.inviter,
				type: UserNotificationType.GameInvitationAccepted,
				actor: invitation.invitee,
				invitation,
			},
		]);
	}
}
