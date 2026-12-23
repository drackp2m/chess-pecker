import type { LiveGameReply, PlayLiveMoveRequest } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { LiveGameRefereeService } from '../live-game-referee.service';
import { playMove } from '../util/live-game-rules.util';

@Injectable()
export class PlayLiveMoveUseCase {
	constructor(
		@Inject(LiveGameRefereeService)
		private readonly liveGameRefereeService: LiveGameRefereeService,
	) {}

	async execute(
		userUuid: string,
		{ uuid, known, move }: PlayLiveMoveRequest,
	): Promise<LiveGameReply> {
		return this.liveGameRefereeService.change({ uuid, userUuid }, (game, nowMs) =>
			playMove(game, userUuid, { known, move }, nowMs),
		);
	}
}
