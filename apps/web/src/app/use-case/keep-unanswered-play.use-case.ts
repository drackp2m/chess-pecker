import { Injectable, inject } from '@angular/core';

import { UnansweredPlay } from '@app/repository/definition/friend-game-schema.interface';
import { FriendGameRepository } from '@app/repository/friend-game.repository';

const NOTHING: UnansweredPlay = { move: null, explorations: [] };

@Injectable({
	providedIn: 'root',
})
export class KeepUnansweredPlayUseCase {
	private readonly repository = inject(FriendGameRepository);

	async execute(uuid: string, change: Partial<UnansweredPlay>): Promise<void> {
		await this.repository.transaction(['friendGame'], 'readwrite', async (transaction) => {
			const table = transaction.table('friendGame');
			const row = await table.find(uuid);

			if ('playing' !== row?.status) {
				return;
			}

			const { unanswered: known, ...replica } = row;
			const unanswered = { ...NOTHING, ...known, ...change };

			if (!isEmpty(unanswered)) {
				await table.upsert({ ...replica, unanswered });
			} else if (undefined !== known) {
				await table.upsert(replica);
			}
		});
	}
}

function isEmpty({ move, explorations }: UnansweredPlay): boolean {
	return null === move && 0 === explorations.length;
}
