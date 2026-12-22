import type { GameDetail } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { isReachedThrough } from '../../lineage/util/lineage-access.util';
import { loadViewer } from '../../privacy/util/load-viewer.util';
import { User } from '../../user/user.entity';
import { GameRepository } from '../game.repository';
import { presentGame } from '../util/game-detail.util';
import { canSeeGame, gamePeople } from '../util/game-people.util';

@Injectable()
export class GetGameUseCase {
	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(GameRepository)
		private readonly gameRepository: GameRepository,
	) {}

	async execute(user: User, uuid: string, via?: string): Promise<GameDetail> {
		const game = await this.gameRepository.getOne(
			{ uuid },
			{ populate: ['owner', 'white', 'black'] },
		);
		const entityManager = this.entityManager.fork();
		const viewer = await loadViewer(entityManager, user, gamePeople(game));

		if (
			!canSeeGame(viewer, game) &&
			!(await isReachedThrough(entityManager, user, via, { entity: 'game', uuid }))
		) {
			throw new NotFoundException('not exists', 'game');
		}

		return presentGame(viewer, game);
	}
}
