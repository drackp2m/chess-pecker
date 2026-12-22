import { IDBPObjectStore, IDBPTransaction, StoreNames } from 'idb';

import { AppSchema, AppSchemaV33 } from '@app/repository/definition/app-schema.interface';
import { AttemptDraftRow } from '@app/repository/definition/attempt-draft-schema.interface';
import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { Migration } from '@app/repository/definition/migration.interface';

type VersionChange = IDBPTransaction<AppSchemaV33, StoreNames<AppSchemaV33>[], 'versionchange'>;

type NextAttemptStore = IDBPObjectStore<
	AppSchema,
	StoreNames<AppSchema>[],
	'attempt',
	'versionchange'
>;

export const renameAttemptFieldsMigration: Migration<AppSchemaV33> = {
	version: 34,
	kind: 'data',
	description: 'rename the attempt fields to explorations and ordinal, and their indexes',
	apply: async ({ transaction }) => {
		const attempt = transaction.objectStore('attempt');

		attempt.deleteIndex('cycleUuid-position');
		attempt.deleteIndex('roundUuid-position');

		await renameFields(transaction, 'attempt');
		await renameFields(transaction, 'attemptDraft');

		const renamed = attempt as unknown as NextAttemptStore;

		renamed.createIndex('cycleUuid-ordinal', ['cycleUuid', 'ordinal']);
		renamed.createIndex('roundUuid-ordinal', ['roundUuid', 'ordinal']);
	},
};

async function renameFields(
	transaction: VersionChange,
	name: 'attempt' | 'attemptDraft',
): Promise<void> {
	const store = transaction.objectStore(name);

	for (let cursor = await store.openCursor(); null !== cursor; cursor = await cursor.continue()) {
		const { freePlayRuns, position, ...kept } = cursor.value;
		const renamed: AttemptDraftRow | AttemptRow = {
			...kept,
			explorations: freePlayRuns,
			...(undefined === position ? {} : { ordinal: position }),
		};

		await cursor.update(renamed as never);
	}
}
