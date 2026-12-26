import { CustomRepository } from '../../shared/util/custom-entity.repository';

import { GameInvitationStatus } from './definition/game-invitation-status.enum';
import { GameInvitation } from './game-invitation.entity';
import { invitationExpiryLimit } from './util/invitation-window.util';

export class GameInvitationRepository extends CustomRepository<GameInvitation> {
	async getManyPendingOf(userUuid: string): Promise<GameInvitation[]> {
		return this.getMany(
			{
				status: GameInvitationStatus.Pending,
				createdAt: { $gt: invitationExpiryLimit() },
				$or: [{ inviter: userUuid }, { invitee: userUuid }],
			},
			{ populate: ['inviter', 'invitee'], orderBy: { createdAt: 'desc', uuid: 'desc' } },
		);
	}

	async existsPending(inviterUuid: string, inviteeUuid: string): Promise<boolean> {
		const pending = await this.getMany(
			{
				status: GameInvitationStatus.Pending,
				createdAt: { $gt: invitationExpiryLimit() },
				inviter: inviterUuid,
				invitee: inviteeUuid,
			},
			{ limit: 1 },
		);

		return 0 < pending.length;
	}

	async hasAskedRematch(inviterUuid: string, gameUuid: string): Promise<boolean> {
		const asked = await this.getMany(
			{
				status: GameInvitationStatus.Pending,
				createdAt: { $gt: invitationExpiryLimit() },
				inviter: inviterUuid,
				rematchOf: gameUuid,
			},
			{ limit: 1 },
		);

		return 0 < asked.length;
	}

	async getOneOf(userUuid: string, uuid: string): Promise<GameInvitation> {
		return this.getOne(
			{ uuid, $or: [{ inviter: userUuid }, { invitee: userUuid }] },
			{ populate: ['inviter', 'invitee'] },
		);
	}

	async deleteExpired(inviterUuid: string, inviteeUuid: string): Promise<void> {
		await this.deleteMany({
			status: GameInvitationStatus.Pending,
			createdAt: { $lte: invitationExpiryLimit() },
			inviter: inviterUuid,
			invitee: inviteeUuid,
		});
	}
}
