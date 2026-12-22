import type { Lineage } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { loadViewer } from '../../privacy/util/load-viewer.util';
import { User } from '../../user/user.entity';
import type { LineageRef } from '../definition/lineage-ref.interface';
import { isReachedThrough } from '../util/lineage-access.util';
import { canSeeNode, loadLineageNodes, nodePeople, presentLink } from '../util/lineage-node.util';
import { loadLineagePath } from '../util/lineage-path.util';

@Injectable()
export class GetLineageUseCase {
	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
	) {}

	async execute(user: User, target: LineageRef, via?: string): Promise<Lineage> {
		const entityManager = this.entityManager.fork();
		const { refs, hasMore } = await loadLineagePath(entityManager, target.uuid);
		const nodes = await loadLineageNodes(entityManager, refs);
		const [start] = nodes;

		if (target.entity !== start?.entity) {
			throw new NotFoundException('not exists', target.entity);
		}

		const viewer = await loadViewer(entityManager, user, nodes.flatMap(nodePeople));

		if (!canSeeNode(viewer, start) && !(await isReachedThrough(entityManager, user, via, target))) {
			throw new NotFoundException('not exists', target.entity);
		}

		return { links: nodes.map((node) => presentLink(viewer, node)), hasMore };
	}
}
