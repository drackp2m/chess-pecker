import { DEFAULT_PAGE_SIZE } from '@chesspecker/api-definitions';
import type {
	CountedPage,
	GameDetail,
	NewestPageRequestParsed,
} from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { pageOf } from '../../../shared/util/newest-page';
import { loadViewer } from '../../privacy/util/load-viewer.util';
import { User } from '../../user/user.entity';
import { GameRepository } from '../game.repository';
import { presentGame } from '../util/game-detail.util';
import { gamePeople } from '../util/game-people.util';

@Injectable()
export class ListGameExceptionsUseCase {
	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(GameRepository)
		private readonly gameRepository: GameRepository,
	) {}

	async execute(user: User, request: NewestPageRequestParsed): Promise<CountedPage<GameDetail>> {
		const { before, beforeUuid, limit = DEFAULT_PAGE_SIZE } = request;
		const [games, total] = await Promise.all([
			this.gameRepository.getManyExceptionsOf(user.uuid, { before, beforeUuid, limit: limit + 1 }),
			this.gameRepository.countExceptionsOf(user.uuid),
		]);
		const { items, hasMore } = pageOf(games, limit);
		const viewer = await loadViewer(this.entityManager.fork(), user, items.flatMap(gamePeople));

		return { items: items.map((game) => presentGame(viewer, game)), hasMore, total };
	}
}
