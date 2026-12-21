import { IDBPDatabase } from 'idb';

import { AppSchema, AppSchemaV29 } from '@app/repository/definition/app-schema.interface';
import { Migration } from '@app/repository/definition/migration.interface';

export const renameBookmarkStoreMigration: Migration<AppSchemaV29> = {
	version: 30,
	kind: 'data',
	description: 'rename the store that files exercises under a list to puzzleBookmark',
	apply: async ({ database, transaction }) => {
		const rows = await transaction.objectStore('bookmark').getAll();
		const bookmarks = (database as unknown as IDBPDatabase<AppSchema>).createObjectStore(
			'puzzleBookmark',
			{ keyPath: 'lichessId' },
		);

		await Promise.all(rows.map((row) => bookmarks.put(row)));

		database.deleteObjectStore('bookmark');
	},
};
