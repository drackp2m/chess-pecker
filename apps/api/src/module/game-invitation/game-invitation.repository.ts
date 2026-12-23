import { CustomRepository } from '../../shared/util/custom-entity.repository';

import { GameInvitationStatus } from './definition/game-invitation-status.enum';
import { GameInvitation } from './game-invitation.entity';

export class GameInvitationRepository extends CustomRepository<GameInvitation> {
	async getManyPendingOf(userUuid: string): Promise<GameInvitation[]> {
		return this.getMany(
			{
				status: GameInvitationStatus.Pending,
				$or: [{ inviter: userUuid }, { invitee: userUuid }],
			},
			{ populate: ['inviter', 'invitee'], orderBy: { createdAt: 'desc', uuid: 'desc' } },
		);
	}

	async existsPending(inviterUuid: string, inviteeUuid: string): Promise<boolean> {
		const pending = await this.getMany(
			{ status: GameInvitationStatus.Pending, inviter: inviterUuid, invitee: inviteeUuid },
			{ limit: 1 },
		);

		return 0 < pending.length;
	}
}
