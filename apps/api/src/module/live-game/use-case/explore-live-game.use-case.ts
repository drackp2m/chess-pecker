import type { ExploreLiveGameRequest, LiveGameReply } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { LiveGameRefereeService } from '../live-game-referee.service';
import { explore } from '../util/live-game-exploration.util';

@Injectable()
export class ExploreLiveGameUseCase {
	constructor(
		@Inject(LiveGameRefereeService)
		private readonly liveGameRefereeService: LiveGameRefereeService,
	) {}

	async execute(
		userUuid: string,
		{ uuid, index, exploration }: ExploreLiveGameRequest,
	): Promise<LiveGameReply> {
		return this.liveGameRefereeService.change({ uuid, userUuid }, (game) =>
			explore(game, userUuid, { index, exploration }),
		);
	}
}
