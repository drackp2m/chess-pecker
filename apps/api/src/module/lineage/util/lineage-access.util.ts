import { EntityManager } from '@mikro-orm/core';

import { loadViewer } from '../../privacy/util/load-viewer.util';
import { User } from '../../user/user.entity';
import type { LineageRef } from '../definition/lineage-ref.interface';

import { canSeeNode, loadLineageNodes, nodePeople } from './lineage-node.util';
import { loadLineagePath } from './lineage-path.util';

export async function isReachedThrough(
	entityManager: EntityManager,
	user: User,
	via: string | undefined,
	target: LineageRef,
): Promise<boolean> {
	if (undefined === via) {
		return false;
	}

	const { refs } = await loadLineagePath(entityManager, via);

	if (!refs.some((ref) => target.entity === ref.entity && target.uuid === ref.uuid)) {
		return false;
	}

	const [start] = await loadLineageNodes(entityManager, refs.slice(0, 1));

	return (
		undefined !== start &&
		canSeeNode(await loadViewer(entityManager, user, nodePeople(start)), start)
	);
}
