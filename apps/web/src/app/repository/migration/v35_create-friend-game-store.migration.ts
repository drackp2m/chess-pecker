import { IDBPDatabase } from 'idb';

import { AppSchema, AppSchemaV34 } from '@app/repository/definition/app-schema.interface';
import { Migration } from '@app/repository/definition/migration.interface';

export const createFriendGameStoreMigration: Migration<AppSchemaV34> = {
	version: 35,
	kind: 'schema',
	description: 'keep a copy of the finished games played with friends',
	apply: ({ database }) => {
		(database as unknown as IDBPDatabase<AppSchema>).createObjectStore('friendGame', {
			keyPath: 'uuid',
		});
	},
};
