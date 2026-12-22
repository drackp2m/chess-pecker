import type { PositionDetail } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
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

	async execute(user: User, uuid: string): Promise<PositionDetail> {
		const position = await this.positionRepository.getOne({ uuid }, { populate: ['owner'] });
		const viewer = await loadViewer(this.entityManager.fork(), user, [positionOwner(position)]);

		if (!canSeePosition(viewer, position)) {
			throw new NotFoundException('not exists', 'position');
		}

		return presentPosition(viewer, position);
	}
}
