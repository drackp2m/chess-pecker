import type { GameInvitation as GameInvitationResponse } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { ListFriendsUseCase } from '../../friendship/use-case/list-friends.use-case';
import { LiveGameRefereeService } from '../../live-game/live-game-referee.service';
import { User } from '../../user/user.entity';
import { startFriendGame } from '../util/friend-game.util';
import { presentInvitation } from '../util/game-invitation.util';
import { confirmWithinMs } from '../util/invitation-window.util';
import { lockPendingInvitation } from '../util/lock-pending-invitation.util';

import { AnnounceGameInvitationUseCase } from './announce-game-invitation.use-case';
import { CheckClockPlayersUseCase } from './check-clock-players.use-case';

@Injectable()
export class ConfirmGameInvitationUseCase {
	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(ListFriendsUseCase)
		private readonly listFriendsUseCase: ListFriendsUseCase,
		@Inject(CheckClockPlayersUseCase)
		private readonly checkClockPlayersUseCase: CheckClockPlayersUseCase,
		@Inject(LiveGameRefereeService)
		private readonly liveGameRefereeService: LiveGameRefereeService,
		@Inject(AnnounceGameInvitationUseCase)
		private readonly announceGameInvitationUseCase: AnnounceGameInvitationUseCase,
	) {}

	async execute(user: User, uuid: string): Promise<GameInvitationResponse> {
		const friends = await this.listFriendsUseCase.execute(user);
		const invitation = await this.entityManager.transactional(async (entityManager) => {
			const pending = await lockPendingInvitation(entityManager, uuid, ['inviter'], user);

			if (!friends.some((friend) => friend.uuid === pending.invitee.uuid)) {
				throw new ForbiddenException('not a friend', 'invitation');
			}

			if (null === confirmWithinMs(pending.readyAt)) {
				throw new PreconditionFailedException('not ready', 'invitation');
			}

			await this.checkClockPlayersUseCase.execute(pending, 'invitee');
			startFriendGame(entityManager, pending);

			return pending;
		});

		await this.liveGameRefereeService.settle({ uuid: invitation.game?.uuid ?? '' });
		this.announceGameInvitationUseCase.execute(invitation);

		return presentInvitation(invitation);
	}
}
