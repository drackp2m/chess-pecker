import type { LiveGame } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { Game } from '../../game/game.entity';
import { GameRepository } from '../../game/game.repository';
import { LiveGamePresenceService } from '../live-game-presence.service';
import { LiveGameRefereeService } from '../live-game-referee.service';
import { elapsedNow, hasFlagFallen } from '../util/live-game-clock.util';
import { presentLiveGame } from '../util/live-game.util';

@Injectable()
export class ListLiveGamesUseCase {
	constructor(
		@Inject(GameRepository)
		private readonly gameRepository: GameRepository,
		@Inject(LiveGameRefereeService)
		private readonly liveGameRefereeService: LiveGameRefereeService,
		@Inject(LiveGamePresenceService)
		private readonly liveGamePresenceService: LiveGamePresenceService,
	) {}

	async execute(userUuid: string): Promise<LiveGame[]> {
		const games = await this.gameRepository.getManyLiveOf(userUuid);
		const live: Game[] = [];

		for (const game of games) {
			if (hasFlagFallen(game, elapsedNow(game))) {
				await this.liveGameRefereeService.settle({ uuid: game.uuid });
			} else {
				live.push(game);
			}
		}

		return live.map((game) => presentLiveGame(game, this.liveGamePresenceService.of(game)));
	}
}
