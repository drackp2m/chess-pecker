import type { AskVariantRequest, LiveGameReply } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { LiveGameRefereeService } from '../live-game-referee.service';
import { askVariant } from '../util/live-game-variant.util';

@Injectable()
export class AskVariantUseCase {
	constructor(
		@Inject(LiveGameRefereeService)
		private readonly liveGameRefereeService: LiveGameRefereeService,
	) {}

	async execute(userUuid: string, { uuid, ...variant }: AskVariantRequest): Promise<LiveGameReply> {
		return this.liveGameRefereeService.change({ uuid, userUuid }, (game, nowMs) =>
			askVariant(game, userUuid, variant, nowMs),
		);
	}
}
