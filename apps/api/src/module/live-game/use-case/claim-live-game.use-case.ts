import type { LiveGameReply } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { LiveGamePresenceService } from '../live-game-presence.service';
import { LiveGameRefereeService } from '../live-game-referee.service';
import { claimVictory, colorOf, opposite } from '../util/live-game-rules.util';

@Injectable()
export class ClaimLiveGameUseCase {
	constructor(
		@Inject(LiveGameRefereeService)
		private readonly liveGameRefereeService: LiveGameRefereeService,
		@Inject(LiveGamePresenceService)
		private readonly liveGamePresenceService: LiveGamePresenceService,
	) {}

	async execute(userUuid: string, uuid: string): Promise<LiveGameReply> {
		return this.liveGameRefereeService.change({ uuid, userUuid }, (game, nowMs) => {
			const presence = this.liveGamePresenceService.of(game);
			const rival = opposite(colorOf(game, userUuid) ?? 'white');

			return claimVictory(game, userUuid, { nowMs, claimAtMs: presence[rival].claimAtMs });
		});
	}
}
