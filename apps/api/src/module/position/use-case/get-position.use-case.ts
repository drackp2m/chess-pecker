import type { PositionDetail } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { isReachedThrough } from '../../lineage/util/lineage-access.util';
import { loadViewer } from '../../privacy/util/load-viewer.util';
import { User } from '../../user/user.entity';
import { PositionRepository } from '../position.repository';
import { canSeePosition, positionOwner, presentPosition } from '../util/position-detail.util';

@Injectable()
export class GetPositionUseCase {
	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(PositionRepository)
		private readonly positionRepository: PositionRepository,
	) {}

	async execute(user: User, uuid: string, via?: string): Promise<PositionDetail> {
		const position = await this.positionRepository.getOne({ uuid }, { populate: ['owner'] });
		const entityManager = this.entityManager.fork();
		const viewer = await loadViewer(entityManager, user, [positionOwner(position)]);

		if (
			!canSeePosition(viewer, position) &&
			!(await isReachedThrough(entityManager, user, via, { entity: 'position', uuid }))
		) {
			throw new NotFoundException('not exists', 'position');
		}

		return presentPosition(viewer, position);
	}
}
