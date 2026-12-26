import { Injectable, inject } from '@angular/core';

import { UnansweredExploration } from '@app/repository/definition/friend-game-schema.interface';
import { ApiSocketService } from '@app/service/api-socket.service';

export interface ExplorationAnswer {
	readonly index: number;
	readonly count: number;
}

@Injectable({
	providedIn: 'root',
})
export class SendExplorationUseCase {
	private readonly apiSocket = inject(ApiSocketService);

	async execute(
		uuid: string,
		{ index, exploration }: UnansweredExploration,
		count: number,
	): Promise<ExplorationAnswer | undefined> {
		const { at, events } = exploration;
		const place = index ?? count;
		const reply = await this.apiSocket.request('live-game:explore', {
			uuid,
			index: place,
			exploration: { at, events: [...events] },
		});
		const { game } = reply;

		if ('refused' === reply.kind && 'stale' === reply.reason && undefined !== game) {
			return this.execute(uuid, { exploration }, game.explorations.length);
		}

		return 'refused' === reply.kind && 'failed' === reply.reason
			? undefined
			: { index: place, count: game?.explorations.length ?? count };
	}
}
