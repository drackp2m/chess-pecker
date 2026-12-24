import type { AnswerUndoRequest, LiveGameReply } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { LiveGameRefereeService } from '../live-game-referee.service';
import { answerUndo } from '../util/live-game-undo.util';

@Injectable()
export class AnswerUndoUseCase {
	constructor(
		@Inject(LiveGameRefereeService)
		private readonly liveGameRefereeService: LiveGameRefereeService,
	) {}

	async execute(userUuid: string, { uuid, ...answer }: AnswerUndoRequest): Promise<LiveGameReply> {
		return this.liveGameRefereeService.change({ uuid, userUuid }, (game, nowMs) =>
			answerUndo(game, userUuid, answer, nowMs),
		);
	}
}
