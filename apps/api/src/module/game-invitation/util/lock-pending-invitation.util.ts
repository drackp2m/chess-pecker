import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/core';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { User } from '../../user/user.entity';
import { GameInvitationStatus } from '../definition/game-invitation-status.enum';
import { GameInvitation } from '../game-invitation.entity';

import { isInvitationExpired } from './invitation-window.util';

type InvitationRole = 'inviter' | 'invitee';

export async function lockPendingInvitation(
	entityManager: EntityManager,
	uuid: string,
	roles: readonly InvitationRole[],
	user: User,
): Promise<GameInvitation> {
	const invitation = await entityManager.findOne(
		GameInvitation,
		{ uuid },
		{ lockMode: LockMode.PESSIMISTIC_WRITE },
	);

	if (null === invitation || !roles.some((role) => user.uuid === invitation[role].uuid)) {
		throw new NotFoundException('not exists', 'invitation');
	}

	if (GameInvitationStatus.Pending !== invitation.status) {
		throw new PreconditionFailedException('already answered', 'invitation');
	}

	if (isInvitationExpired(invitation.createdAt)) {
		throw new NotFoundException('not exists', 'invitation');
	}

	await entityManager.populate(invitation, ['inviter', 'invitee']);

	return invitation;
}
