import { DEFAULT_PAGE_SIZE } from '@chesspecker/api-definitions';
import type { GameDetail, ListOfUserRequestParsed, ListPage } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { pageOf } from '../../../shared/util/newest-page';
import { loadViewer } from '../../privacy/util/load-viewer.util';
import { User } from '../../user/user.entity';
import { UserRepository } from '../../user/user.repository';
import { GameRepository } from '../game.repository';
import { presentGame } from '../util/game-detail.util';
import { gamePeople } from '../util/game-people.util';

@Injectable()
export class ListGamesOfUserUseCase {
	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(UserRepository)
		private readonly userRepository: UserRepository,
		@Inject(GameRepository)
		private readonly gameRepository: GameRepository,
	) {}

	async execute(user: User, request: ListOfUserRequestParsed): Promise<ListPage<GameDetail>> {
		const { username, before, beforeUuid, limit = DEFAULT_PAGE_SIZE } = request;
		const shown = await this.userRepository.getOne({ username });
		const entityManager = this.entityManager.fork();
		const person = { user: shown, visibility: shown.gameVisibility };
		const levels = (await loadViewer(entityManager, user, [person])).levelsOf(shown);

		if (0 === levels.length) {
			return { items: [], hasMore: false };
		}

		const { items, hasMore } = pageOf(
			await this.gameRepository.getManyShownBy(shown, levels, {
				before,
				beforeUuid,
				limit: limit + 1,
			}),
			limit,
		);
		const viewer = await loadViewer(entityManager, user, items.flatMap(gamePeople));

		return { items: items.map((game) => presentGame(viewer, game)), hasMore };
	}
}
