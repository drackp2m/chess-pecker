import { RECORDED_GAME_KINDS } from '@chesspecker/api-definitions';

import { AppSchemaV30 } from '@app/repository/definition/app-schema.interface';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { Migration } from '@app/repository/definition/migration.interface';
import { PendingStore } from '@app/repository/definition/pending-schema.interface';

export const markGamesPendingMigration: Migration<AppSchemaV30> = {
	version: 31,
	kind: 'data',
	description: 'index the games for sync and leave every one waiting to go up, with its record',
	apply: async ({ transaction }) => {
		const store = transaction.objectStore('game') as unknown as PendingStore<'versionchange'>;

		store.createIndex('clientRef', 'clientRef');
		store.createIndex('pendingSince', 'pendingSince');
		store.createIndex('rejectedAt', 'rejectedAt');

		const games = transaction.objectStore('game');

		for (let cursor = await games.openCursor(); null !== cursor; cursor = await cursor.continue()) {
			await cursor.update(toPending(cursor.value));
		}
	},
};

function toPending(game: GameRow): GameRow {
	const isRecorded = RECORDED_GAME_KINDS.includes(game.kind);

	return {
		...game,
		...(isRecorded && undefined === game.record ? { record: game.moves } : {}),
		clientRef: game.clientRef ?? game.uuid,
		pendingSince: game.pendingSince ?? game.updatedAt,
	};
}
