import { Injectable, inject } from '@angular/core';
import type { FriendGame } from '@chesspecker/api-definitions';

import { FriendGameRow } from '@app/repository/definition/friend-game-schema.interface';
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

		const savedAt = new Date();
		const rows = games.flatMap((game) => FriendGameMapper.toRow(game, user.uuid, savedAt) ?? []);

		await this.repository.transaction(['friendGame'], 'readwrite', async (transaction) => {
			const table = transaction.table('friendGame');

			await Promise.all(
				rows.map(async (row) => {
					const known = await table.find(row.uuid);

					if (!isBehind(row, known)) {
						await table.upsert(withUnanswered(row, known));
					}
				}),
			);
		});
	}
}

function withUnanswered(row: FriendGameRow, known: FriendGameRow | undefined): FriendGameRow {
	return 'playing' === row.status && 'playing' === known?.status && undefined !== known.unanswered
		? { ...row, unanswered: known.unanswered }
		: row;
}

function isBehind(row: FriendGameRow, known: FriendGameRow | undefined): boolean {
	return (
		'playing' === row.status &&
		undefined !== known &&
		('over' === known.status || row.record.length < known.record.length)
	);
}
