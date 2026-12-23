import { EntityManager } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { User } from '../../user/user.entity';
import { lockPendingInvitation } from '../util/lock-pending-invitation.util';

import { AnnounceGameInvitationUseCase } from './announce-game-invitation.use-case';

@Injectable()
export class PostponeGameInvitationUseCase {
	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(AnnounceGameInvitationUseCase)
		private readonly announceGameInvitationUseCase: AnnounceGameInvitationUseCase,
	) {}

	async execute(user: User, uuid: string): Promise<void> {
		const invitation = await this.entityManager.transactional(async (entityManager) => {
			const roles = ['inviter', 'invitee'] as const;
			const pending = await lockPendingInvitation(entityManager, uuid, roles, user);

			pending.readyAt = null;

			return pending;
		});

		this.announceGameInvitationUseCase.execute(invitation);
	}
}
