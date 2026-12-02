import {
	IDBCursor,
	IDBDatabase,
	IDBFactory,
	IDBIndex,
	IDBKeyRange,
	IDBObjectStore,
	IDBRequest,
	IDBTransaction,
} from 'fake-indexeddb';
import { IDBPDatabase, openDB } from 'idb';
import { describe, expect, it } from 'vitest';

import { AppSchema, AppSchemaV29 } from '@app/repository/definition/app-schema.interface';
import { BookmarkRow } from '@app/repository/definition/bookmark-schema.interface';
import { Repository } from '@app/util/repository';

const CREATED = new Date('2026-11-20T09:00:00.000Z');

const UPDATED = new Date('2026-12-01T18:00:00.000Z');

const FAVORITE: BookmarkRow = {
	lichessId: 'AbCd1',
	type: 'favorite',
	attemptUuid: 'attempt-1',
	createdAt: CREATED,
	updatedAt: UPDATED,
	syncedAt: UPDATED,
	history: [{ uuid: 'history-1', type: 'favorite', createdAt: CREATED, syncedAt: CREATED }],
};

const REMOVED: BookmarkRow = {
	lichessId: 'EfGh2',
	type: 'favorite',
	createdAt: CREATED,
	updatedAt: UPDATED,
	removedAt: UPDATED,
};

function installIndexedDb(): void {
	Object.assign(globalThis, {
		indexedDB: new IDBFactory(),
		IDBCursor,
		IDBDatabase,
		IDBIndex,
		IDBKeyRange,
		IDBObjectStore,
		IDBRequest,
		IDBTransaction,
	});
}

async function seedV29(rows: readonly BookmarkRow[]): Promise<void> {
	const database = await openDB<AppSchemaV29>('chess-pecker', 29, {
		upgrade: (opened, oldVersion, newVersion, transaction) => {
			void Repository.applyMigrations(opened, oldVersion, newVersion, transaction);
		},
	});

	for (const row of rows) {
		await database.put('bookmark', row);
	}

	database.close();
}

async function migrate(rows: readonly BookmarkRow[]): Promise<IDBPDatabase<AppSchema>> {
	installIndexedDb();

	await seedV29(rows);

	return openDB<AppSchema>('chess-pecker', 30, {
		upgrade: (database, oldVersion, newVersion, transaction) => {
			void Repository.applyMigrations(database, oldVersion, newVersion, transaction);
		},
	});
}

describe('v30, the bookmark store renamed to puzzleBookmark', () => {
	it('creates an empty store on a device that never filed an exercise', async () => {
		const database = await migrate([]);

		await expect(database.count('puzzleBookmark')).resolves.toBe(0);
	});

	it('moves every row as it was, removals still waiting to be pushed included', async () => {
		const database = await migrate([FAVORITE, REMOVED]);

		await expect(database.getAll('puzzleBookmark')).resolves.toEqual([FAVORITE, REMOVED]);
	});

	it('finds each row again by its exercise', async () => {
		const database = await migrate([FAVORITE, REMOVED]);

		await expect(database.get('puzzleBookmark', 'AbCd1')).resolves.toEqual(FAVORITE);
	});

	it('drops the store under its old name', async () => {
		(await migrate([FAVORITE])).close();

		const database = await openDB('chess-pecker');

		expect(database.objectStoreNames.contains('bookmark')).toBe(false);

		database.close();
	});
});
