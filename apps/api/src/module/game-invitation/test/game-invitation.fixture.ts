import type { EntityData } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/core';

import { relate } from '../../privacy/test/relation.fixture';
import { START_FEN } from '../../sync/test/game.fixture';
import { resetTrainingFixtures, seedUser } from '../../sync/test/training-tree.fixture';
import { User } from '../../user/user.entity';
import { GameInvitationStatus } from '../definition/game-invitation-status.enum';
import { GameInvitation } from '../game-invitation.entity';

export const EXPIRED_AT = new Date('2026-01-01T00:00:00.000Z');

export interface SeededInvitation {
	readonly uuid: string;
	readonly inviter: User;
	readonly invitee: User;
}

export async function seedInvitation(
	entityManager: EntityManager,
	over: EntityData<GameInvitation> = {},
): Promise<SeededInvitation> {
	const inviter = await resetTrainingFixtures(entityManager);
	const invitee = await seedUser(entityManager, 'rival');

	await relate(entityManager, inviter, invitee);

	const invitation = new GameInvitation({
		inviter,
		invitee,
		inviterColor: 'black',
		timeControl: '600+2',
		startFen: START_FEN,
		status: GameInvitationStatus.Pending,
		...over,
	});

	await entityManager.fork().persist(invitation).flush();

	return { uuid: invitation.uuid, inviter, invitee };
}

export async function findInvitation(
	entityManager: EntityManager,
	uuid: string,
): Promise<GameInvitation | null> {
	return entityManager.fork().findOne(GameInvitation, { uuid });
}
