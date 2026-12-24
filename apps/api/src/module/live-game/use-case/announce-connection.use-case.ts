import { Inject, Injectable } from '@nestjs/common';

import { LiveGamePresenceService } from '../live-game-presence.service';
import { LiveGameRefereeService } from '../live-game-referee.service';

@Injectable()
export class AnnounceConnectionUseCase {
	constructor(
		@Inject(LiveGameRefereeService)
		private readonly liveGameRefereeService: LiveGameRefereeService,
		@Inject(LiveGamePresenceService)
		private readonly liveGamePresenceService: LiveGamePresenceService,
	) {}

	async execute(userUuid: string): Promise<void> {
		for (const uuid of this.liveGamePresenceService.waitingFor(userUuid)) {
			await this.liveGameRefereeService.announce({ uuid });
		}
	}
}
