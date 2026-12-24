import { Injectable, inject } from '@angular/core';
import type { FriendGame } from '@chesspecker/api-definitions';

import { FriendGameRepository } from '@app/repository/friend-game.repository';
import { SessionStore } from '@app/store/session.store';
import { FriendGameMapper } from '@app/util/friend-game-mapper';

@Injectable({
	providedIn: 'root',
})
export class SaveFriendGamesUseCase {
	private readonly repository = inject(FriendGameRepository);
	private readonly session = inject(SessionStore);

	async execute(games: readonly FriendGame[]): Promise<void> {
		const user = this.session.user();

		if (null === user) {
			return;
		}

		const rows = games.flatMap((game) => FriendGameMapper.toRow(game, user.uuid) ?? []);

		await this.repository.upsertMany('friendGame', rows);
	}
}
