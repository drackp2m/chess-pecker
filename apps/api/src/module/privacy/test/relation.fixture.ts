import type { Visibility } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';

import { FriendshipStatus } from '../../friendship/definition/friendship-status.enum';
import { Friendship } from '../../friendship/friendship.entity';
import { UserBlock } from '../../friendship/user-block.entity';
import { User } from '../../user/user.entity';

export async function relate(
	entityManager: EntityManager,
	requester: User,
	addressee: User,
	status = FriendshipStatus.Accepted,
): Promise<void> {
	const friendship = new Friendship({ requester, addressee, status });

	await entityManager.fork().persist(friendship).flush();
}

export async function block(
	entityManager: EntityManager,
	blocker: User,
	blocked: User,
): Promise<void> {
	const userBlock = new UserBlock({ blocker, blocked });

	await entityManager.fork().persist(userBlock).flush();
}

export async function setProfile(
	entityManager: EntityManager,
	user: User,
	profile: { gameVisibility?: Visibility; positionVisibility?: Visibility },
): Promise<void> {
	await entityManager.fork().nativeUpdate(User, { uuid: user.uuid }, profile);
}
