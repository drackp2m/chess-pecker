import { IDBPDatabase } from 'idb';

import { AppSchema, AppSchemaV31 } from '@app/repository/definition/app-schema.interface';
import { Migration } from '@app/repository/definition/migration.interface';

export const createPositionStoreMigration: Migration<AppSchemaV31> = {
	version: 32,
	kind: 'schema',
	description: 'keep the positions saved here, waiting to go up like the games',
	apply: ({ database }) => {
		const positions = (database as unknown as IDBPDatabase<AppSchema>).createObjectStore(
			'position',
			{ keyPath: 'uuid' },
		);

		positions.createIndex('clientRef', 'clientRef');
		positions.createIndex('pendingSince', 'pendingSince');
		positions.createIndex('rejectedAt', 'rejectedAt');
	},
};
