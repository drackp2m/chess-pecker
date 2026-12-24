import type { LiveGameReply, OpenLiveGameRequest } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { LiveGamePresenceService } from '../live-game-presence.service';
import { LiveGameRefereeService } from '../live-game-referee.service';

export interface LiveGameVisitor {
	readonly userUuid: string;
	readonly socketId: string;
}

@Injectable()
export class OpenLiveGameUseCase {
	constructor(
		@Inject(LiveGameRefereeService)
		private readonly liveGameRefereeService: LiveGameRefereeService,
		@Inject(LiveGamePresenceService)
		private readonly liveGamePresenceService: LiveGamePresenceService,
	) {}

	async execute(
		{ userUuid, socketId }: LiveGameVisitor,
		{ uuid, isWatching }: OpenLiveGameRequest,
	): Promise<LiveGameReply> {
		const target = { uuid, userUuid };
		const hasMoved = isWatching
			? this.liveGamePresenceService.enter(uuid, socketId, userUuid)
			: this.liveGamePresenceService.leave(uuid, socketId);
		const game = hasMoved
			? await this.liveGameRefereeService.announce(target)
			: await this.liveGameRefereeService.settle(target);

		if (undefined === game) {
			this.liveGamePresenceService.leave(uuid, socketId);

			return { kind: 'refused', reason: 'not-found' };
		}

		return { kind: 'done', game };
	}
}
