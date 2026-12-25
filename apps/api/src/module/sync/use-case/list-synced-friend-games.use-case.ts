import type { SyncFriendGame, SyncPageRequestParsed } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { toIsoDate } from '../../../shared/util/to-iso-date';
import { GameRepository } from '../../game/game.repository';
import { presentFriendGame } from '../../live-game/util/live-game.util';
import { User } from '../../user/user.entity';

const DEFAULT_LIMIT = 200;

@Injectable()
export class ListSyncedFriendGamesUseCase {
	constructor(
		@Inject(GameRepository)
		private readonly gameRepository: GameRepository,
	) {}

	async execute(user: User, request: SyncPageRequestParsed): Promise<SyncFriendGame[]> {
		const games = await this.gameRepository.getManyFinishedWithFriends(user.uuid, {
			since: request.since,
			after: request.after,
			limit: request.limit ?? DEFAULT_LIMIT,
		});

		return games.map((game) => ({
			...presentFriendGame(game, user.uuid),
			receivedAt: toIsoDate(game.receivedAt),
		}));
	}
}
