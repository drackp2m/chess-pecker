import type { GetSyncGamesRequestParsed, SyncGame } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { GameRepository } from '../../game/game.repository';
import { toSyncGame } from '../../game/util/sync-game.util';
import { User } from '../../user/user.entity';

const DEFAULT_LIMIT = 200;

@Injectable()
export class ListSyncedGamesUseCase {
	constructor(
		@Inject(GameRepository)
		private readonly gameRepository: GameRepository,
	) {}

	async execute(user: User, request: GetSyncGamesRequestParsed): Promise<SyncGame[]> {
		const games = await this.gameRepository.getManyChangedSince(user.uuid, {
			since: request.since,
			after: request.after,
			limit: request.limit ?? DEFAULT_LIMIT,
		});

		return games.map((game) => toSyncGame(game));
	}
}
