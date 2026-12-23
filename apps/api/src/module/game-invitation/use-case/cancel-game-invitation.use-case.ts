import { EntityManager } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { User } from '../../user/user.entity';
import { GameInvitation } from '../game-invitation.entity';
import { lockPendingInvitation } from '../util/lock-pending-invitation.util';

import { AnnounceGameInvitationUseCase } from './announce-game-invitation.use-case';

@Injectable()
export class CancelGameInvitationUseCase {
	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(AnnounceGameInvitationUseCase)
		private readonly announceGameInvitationUseCase: AnnounceGameInvitationUseCase,
	) {}

	async execute(user: User, uuid: string): Promise<void> {
		const invitation = await this.entityManager.transactional(async (entityManager) => {
			const pending = await lockPendingInvitation(entityManager, uuid, ['inviter'], user);

			await entityManager.nativeDelete(GameInvitation, { uuid });

			return pending;
		});

		this.announceGameInvitationUseCase.execute(invitation);
	}
}
