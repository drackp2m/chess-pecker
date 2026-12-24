import { Inject, Injectable } from '@nestjs/common';

import { LiveGamePresenceService } from '../live-game-presence.service';
import { LiveGameRefereeService } from '../live-game-referee.service';

@Injectable()
export class LeaveLiveGameUseCase {
	constructor(
		@Inject(LiveGameRefereeService)
		private readonly liveGameRefereeService: LiveGameRefereeService,
		@Inject(LiveGamePresenceService)
		private readonly liveGamePresenceService: LiveGamePresenceService,
	) {}

	async execute(socketId: string, uuid: string): Promise<void> {
		if (this.liveGamePresenceService.leave(uuid, socketId)) {
			await this.liveGameRefereeService.announce({ uuid });
		}
	}
}
