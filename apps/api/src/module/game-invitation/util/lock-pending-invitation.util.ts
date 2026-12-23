import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/core';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { User } from '../../user/user.entity';
import { GameInvitationStatus } from '../definition/game-invitation-status.enum';
import { GameInvitation } from '../game-invitation.entity';

export async function lockPendingInvitation(
	entityManager: EntityManager,
	uuid: string,
	role: 'inviter' | 'invitee',
	user: User,
): Promise<GameInvitation> {
	const invitation = await entityManager.findOne(
		GameInvitation,
		{ uuid },
		{ lockMode: LockMode.PESSIMISTIC_WRITE },
	);

	if (invitation?.[role].uuid !== user.uuid) {
		throw new NotFoundException('not exists', 'invitation');
	}

	if (GameInvitationStatus.Pending !== invitation.status) {
		throw new PreconditionFailedException('already answered', 'invitation');
	}

	await entityManager.populate(invitation, ['inviter', 'invitee']);

	return invitation;
}
