import { IDBPTransaction, StoreNames } from 'idb';

import { AppSchemaV26 } from '@app/repository/definition/app-schema.interface';
import { Migration } from '@app/repository/definition/migration.interface';
import { PendingStore } from '@app/repository/definition/pending-schema.interface';

type VersionChange = IDBPTransaction<AppSchemaV26, StoreNames<AppSchemaV26>[], 'versionchange'>;

const SYNC_STORES: StoreNames<AppSchemaV26>[] = [
	'training',
	'trainingGoal',
	'calibrationRound',
	'calibrationPuzzle',
	'trainingPuzzle',
	'cycle',
	'cycleItem',
	'attempt',
];

export const indexRejectedRowsMigration: Migration<AppSchemaV26> = {
	version: 20,
	kind: 'schema',
	description: 'index the rows the server refused, so logging out can count them',
	apply: ({ transaction }) => {
		for (const name of SYNC_STORES) {
			indexRejected(transaction, name);
		}
	},
};

function indexRejected(transaction: VersionChange, name: StoreNames<AppSchemaV26>): void {
	const store = transaction.objectStore(name) as unknown as PendingStore<'versionchange'>;

	store.createIndex('rejectedAt', 'rejectedAt');
}
