import { AppSchemaV29 } from '@app/repository/definition/app-schema.interface';
import { Migration } from '@app/repository/definition/migration.interface';

export const createBookmarkStoreMigration: Migration<AppSchemaV29> = {
	version: 21,
	kind: 'schema',
	description: 'create the store that files exercises under a list',
	apply: ({ database }) => {
		database.createObjectStore('bookmark', { keyPath: 'lichessId' });
	},
};
