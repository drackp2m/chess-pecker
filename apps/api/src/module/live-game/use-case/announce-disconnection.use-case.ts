import { Inject, Injectable } from '@nestjs/common';

import { LiveGamePresenceService } from '../live-game-presence.service';
import { LiveGameRefereeService } from '../live-game-referee.service';

@Injectable()
export class AnnounceDisconnectionUseCase {
	constructor(
		@Inject(LiveGameRefereeService)
		private readonly liveGameRefereeService: LiveGameRefereeService,
		@Inject(LiveGamePresenceService)
		private readonly liveGamePresenceService: LiveGamePresenceService,
	) {}

	async execute(userUuid: string, socketId: string): Promise<void> {
		const left = this.liveGamePresenceService.leaveAll(socketId);
		const waiting = this.liveGamePresenceService.waitingFor(userUuid);

		for (const uuid of new Set([...left, ...waiting])) {
			await this.liveGameRefereeService.announce({ uuid });
		}
	}
}
