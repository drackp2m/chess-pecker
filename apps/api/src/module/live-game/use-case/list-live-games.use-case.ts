import type { LiveGame } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { Game } from '../../game/game.entity';
import { GameRepository } from '../../game/game.repository';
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

		return live.map(presentLiveGame);
	}
}
