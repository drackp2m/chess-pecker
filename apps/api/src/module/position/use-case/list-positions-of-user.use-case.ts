import { DEFAULT_PAGE_SIZE } from '@chesspecker/api-definitions';
import type {
	ListOfUserRequestParsed,
	ListPage,
	PositionDetail,
} from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { pageOf } from '../../../shared/util/newest-page';
import { loadViewer } from '../../privacy/util/load-viewer.util';
import { User } from '../../user/user.entity';
import { UserRepository } from '../../user/user.repository';
import { PositionRepository } from '../position.repository';
import { presentPosition } from '../util/position-detail.util';

@Injectable()
export class ListPositionsOfUserUseCase {
	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(UserRepository)
		private readonly userRepository: UserRepository,
		@Inject(PositionRepository)
		private readonly positionRepository: PositionRepository,
	) {}

	async execute(user: User, request: ListOfUserRequestParsed): Promise<ListPage<PositionDetail>> {
		const { username, before, beforeUuid, limit = DEFAULT_PAGE_SIZE } = request;
		const shown = await this.userRepository.getOne({ username });
		const person = { user: shown, visibility: shown.positionVisibility };
		const viewer = await loadViewer(this.entityManager.fork(), user, [person]);
		const levels = viewer.levelsOf(shown);

		if (0 === levels.length) {
			return { items: [], hasMore: false };
		}

		const { items, hasMore } = pageOf(
			await this.positionRepository.getManyShownBy(shown, levels, {
				before,
				beforeUuid,
				limit: limit + 1,
			}),
			limit,
		);

		return { items: items.map((position) => presentPosition(viewer, position)), hasMore };
	}
}
