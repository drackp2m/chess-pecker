import { Injectable, inject } from '@angular/core';
import type { LiveGameReply } from '@chesspecker/api-definitions';

import { I18n, i18nRef } from '@app/i18n';
import {
	OngoingFriendGameRow,
	UnansweredExploration,
	UnansweredMove,
	UnansweredPlay,
} from '@app/repository/definition/friend-game-schema.interface';
import { ApiSocketService } from '@app/service/api-socket.service';
import { NotificationService } from '@app/service/notification.service';
import { SendExplorationUseCase } from '@app/use-case/send-exploration.use-case';

const NOTICEABLE_MS = 10_000;

@Injectable({
	providedIn: 'root',
})
export class SendUnansweredPlayUseCase {
	private readonly apiSocket = inject(ApiSocketService);
	private readonly notificationService = inject(NotificationService);
	private readonly sendExplorationUseCase = inject(SendExplorationUseCase);

	async execute(row: OngoingFriendGameRow): Promise<UnansweredPlay> {
		const { move, explorations } = row.unanswered ?? { move: null, explorations: [] };

		if (null !== move && !(await this.sendMove(row, move))) {
			return { move, explorations };
		}

		return { move: null, explorations: await this.sendExplorations(row, explorations) };
	}

	private async sendMove(
		row: OngoingFriendGameRow,
		{ known, move, playedAt }: UnansweredMove,
	): Promise<boolean> {
		const reply = await this.apiSocket
			.request('live-game:move', { uuid: row.uuid, known, move })
			.catch(() => undefined);

		if (undefined === reply || ('refused' === reply.kind && 'failed' === reply.reason)) {
			return false;
		}

		const username = row['white' === row.playerColor ? 'black' : 'white']?.username ?? '';

		if (!isPlayed(reply, known, move)) {
			this.notificationService.notify(i18nRef(I18n.common.LIVE_MOVE_LOST, { username }));
		} else if (NOTICEABLE_MS <= Date.now() - playedAt.getTime()) {
			this.notificationService.notify(i18nRef(I18n.common.LIVE_MOVE_DELIVERED, { username }));
		}

		return true;
	}

	private async sendExplorations(
		{ uuid, explorations: replica = [] }: OngoingFriendGameRow,
		explorations: readonly UnansweredExploration[],
	): Promise<readonly UnansweredExploration[]> {
		let count = replica.length;

		for (const [position, exploration] of explorations.entries()) {
			const answer = await this.sendExplorationUseCase
				.execute(uuid, exploration, count)
				.catch(() => undefined);

			if (undefined === answer) {
				return explorations.slice(position);
			}

			({ count } = answer);
		}

		return [];
	}
}

function isPlayed(reply: LiveGameReply, known: number, move: string): boolean {
	return 'done' === reply.kind || move === reply.game?.record[known];
}
