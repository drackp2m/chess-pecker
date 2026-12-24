import type { AnswerDrawRequest, LiveGameReply } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { LiveGameRefereeService } from '../live-game-referee.service';
import { answerDraw } from '../util/live-game-rules.util';

@Injectable()
export class AnswerDrawUseCase {
	constructor(
		@Inject(LiveGameRefereeService)
		private readonly liveGameRefereeService: LiveGameRefereeService,
	) {}

	async execute(userUuid: string, { uuid, isAccepted }: AnswerDrawRequest): Promise<LiveGameReply> {
		return this.liveGameRefereeService.change({ uuid, userUuid }, (game, nowMs) =>
			answerDraw(game, userUuid, isAccepted, nowMs),
		);
	}
}
