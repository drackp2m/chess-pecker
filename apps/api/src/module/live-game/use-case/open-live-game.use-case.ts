import type { LiveGameReply } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { LiveGameRefereeService } from '../live-game-referee.service';

@Injectable()
export class OpenLiveGameUseCase {
	constructor(
		@Inject(LiveGameRefereeService)
		private readonly liveGameRefereeService: LiveGameRefereeService,
	) {}

	async execute(userUuid: string, uuid: string): Promise<LiveGameReply> {
		const game = await this.liveGameRefereeService.settle({ uuid, userUuid });

		return undefined === game ? { kind: 'refused', reason: 'not-found' } : { kind: 'done', game };
	}
}
