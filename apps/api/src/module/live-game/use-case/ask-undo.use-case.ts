import type { AskUndoRequest, LiveGameReply } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { LiveGameRefereeService } from '../live-game-referee.service';
import { askUndo } from '../util/live-game-undo.util';

@Injectable()
export class AskUndoUseCase {
	constructor(
		@Inject(LiveGameRefereeService)
		private readonly liveGameRefereeService: LiveGameRefereeService,
	) {}

	async execute(userUuid: string, { uuid, ...undo }: AskUndoRequest): Promise<LiveGameReply> {
		return this.liveGameRefereeService.change({ uuid, userUuid }, (game, nowMs) =>
			askUndo(game, userUuid, undo, nowMs),
		);
	}
}
