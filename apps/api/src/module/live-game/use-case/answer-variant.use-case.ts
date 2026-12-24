import type { AnswerVariantRequest, LiveGameReply } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { LiveGameRefereeService } from '../live-game-referee.service';
import { answerVariant } from '../util/live-game-variant.util';

@Injectable()
export class AnswerVariantUseCase {
	constructor(
		@Inject(LiveGameRefereeService)
		private readonly liveGameRefereeService: LiveGameRefereeService,
	) {}

	async execute(
		userUuid: string,
		{ uuid, ...answer }: AnswerVariantRequest,
	): Promise<LiveGameReply> {
		return this.liveGameRefereeService.change({ uuid, userUuid }, (game, nowMs) =>
			answerVariant(game, userUuid, answer, nowMs),
		);
	}
}
