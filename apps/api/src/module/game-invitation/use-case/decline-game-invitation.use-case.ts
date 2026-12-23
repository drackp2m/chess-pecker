import { EntityManager } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { User } from '../../user/user.entity';
import { GameInvitationStatus } from '../definition/game-invitation-status.enum';
import { lockPendingInvitation } from '../util/lock-pending-invitation.util';

import { AnnounceGameInvitationUseCase } from './announce-game-invitation.use-case';

@Injectable()
export class DeclineGameInvitationUseCase {
	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(AnnounceGameInvitationUseCase)
		private readonly announceGameInvitationUseCase: AnnounceGameInvitationUseCase,
	) {}

	async execute(user: User, uuid: string): Promise<void> {
		const invitation = await this.entityManager.transactional(async (entityManager) => {
			const pending = await lockPendingInvitation(entityManager, uuid, ['invitee'], user);

			pending.status = GameInvitationStatus.Declined;

			return pending;
		});

		this.announceGameInvitationUseCase.execute(invitation);
	}
}
