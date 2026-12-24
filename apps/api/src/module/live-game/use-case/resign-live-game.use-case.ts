import type { LiveGameReply } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { LiveGameRefereeService } from '../live-game-referee.service';
import { resign } from '../util/live-game-rules.util';

@Injectable()
export class ResignLiveGameUseCase {
	constructor(
		@Inject(LiveGameRefereeService)
		private readonly liveGameRefereeService: LiveGameRefereeService,
	) {}

	async execute(userUuid: string, uuid: string): Promise<LiveGameReply> {
		return this.liveGameRefereeService.change({ uuid, userUuid }, (game, nowMs) =>
			resign(game, userUuid, nowMs),
		);
	}
}
