import { ChessExplorationRepair, ChessExplorations } from '@chesspecker/chess';
import { IDBPTransaction, StoreNames } from 'idb';

import { AppSchemaV33 } from '@app/repository/definition/app-schema.interface';
import { Migration } from '@app/repository/definition/migration.interface';

type VersionChange = IDBPTransaction<AppSchemaV33, StoreNames<AppSchemaV33>[], 'versionchange'>;

export const anchorFreePlayRunsByPlyMigration: Migration<AppSchemaV33> = {
	version: 33,
	kind: 'data',
	description: 'anchor every stored free-play run ply by ply and drop the ones that fit nowhere',
	apply: async ({ transaction, report }) => {
		const attempts = await anchorRuns(transaction, 'attempt');
		const drafts = await anchorRuns(transaction, 'attemptDraft');

		report({ droppedExplorations: attempts + drafts });
	},
};

async function anchorRuns(
	transaction: VersionChange,
	name: 'attempt' | 'attemptDraft',
): Promise<number> {
	const puzzles = transaction.objectStore('puzzle');
	const store = transaction.objectStore(name);
	let dropped = 0;

	for (let cursor = await store.openCursor(); null !== cursor; cursor = await cursor.continue()) {
		const row = cursor.value;

		if (0 === row.freePlayRuns.length) {
			continue;
		}

		const puzzle = await puzzles.get(row.lichessId);
		const repair: ChessExplorationRepair =
			undefined === puzzle
				? { explorations: [], dropped: row.freePlayRuns.length }
				: ChessExplorations.repair(puzzle.fen, row.record, row.freePlayRuns);

		dropped += repair.dropped;
		await cursor.update({ ...row, freePlayRuns: repair.explorations });
	}

	return dropped;
}
