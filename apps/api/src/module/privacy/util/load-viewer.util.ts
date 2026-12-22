import { EntityManager } from '@mikro-orm/core';

import { FriendshipStatus } from '../../friendship/definition/friendship-status.enum';
import { Friendship } from '../../friendship/friendship.entity';
import { UserBlock } from '../../friendship/user-block.entity';
import { User } from '../../user/user.entity';
import type { Person } from '../definition/person.interface';
import { Viewer } from '../definition/viewer';

export async function loadViewer(
	entityManager: EntityManager,
	user: User,
	people: readonly Person[],
): Promise<Viewer> {
	const uuids = new Set(people.map((person) => person.user.uuid));

	uuids.delete(user.uuid);

	if (0 === uuids.size) {
		return new Viewer(user.uuid, { friends: new Set(), blocked: new Set() });
	}

	const others = [...uuids];

	return new Viewer(user.uuid, {
		friends: await loadFriends(entityManager, user, others),
		blocked: await loadBlocked(entityManager, user, others),
	});
}

async function loadFriends(
	entityManager: EntityManager,
	user: User,
	others: readonly string[],
): Promise<ReadonlySet<string>> {
	const friendships = await entityManager.find(Friendship, {
		status: FriendshipStatus.Accepted,
		$or: [
			{ requester: user.uuid, addressee: { $in: [...others] } },
			{ requester: { $in: [...others] }, addressee: user.uuid },
		],
	});

	return new Set(
		friendships.map(({ requester, addressee }) => otherOf(user, requester, addressee)),
	);
}

async function loadBlocked(
	entityManager: EntityManager,
	user: User,
	others: readonly string[],
): Promise<ReadonlySet<string>> {
	const blocks = await entityManager.find(UserBlock, {
		$or: [
			{ blocker: user.uuid, blocked: { $in: [...others] } },
			{ blocker: { $in: [...others] }, blocked: user.uuid },
		],
	});

	return new Set(blocks.map(({ blocker, blocked }) => otherOf(user, blocker, blocked)));
}

function otherOf(user: User, one: User, other: User): string {
	return one.uuid === user.uuid ? other.uuid : one.uuid;
}
