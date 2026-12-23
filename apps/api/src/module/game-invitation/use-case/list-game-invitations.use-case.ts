import type { GameInvitations } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { User } from '../../user/user.entity';
import { GameInvitationRepository } from '../game-invitation.repository';
import { presentInvitation } from '../util/game-invitation.util';

@Injectable()
export class ListGameInvitationsUseCase {
	constructor(
		@Inject(GameInvitationRepository)
		private readonly gameInvitationRepository: GameInvitationRepository,
	) {}

	async execute(user: User): Promise<GameInvitations> {
		const pending = await this.gameInvitationRepository.getManyPendingOf(user.uuid);

		return {
			received: pending
				.filter((invitation) => invitation.invitee.uuid === user.uuid)
				.map(presentInvitation),
			sent: pending
				.filter((invitation) => invitation.inviter.uuid === user.uuid)
				.map(presentInvitation),
		};
	}
}
