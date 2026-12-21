import { TestBed } from '@angular/core/testing';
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
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DatabaseUpgrade } from '@app/definition/database-upgrade.type';
import { IndexedDbConnection } from '@app/repository/indexed-db.connection';
import { Repository } from '@app/util/repository';

type Database = typeof IDBDatabase.prototype;

type CreateObjectStore = typeof IDBDatabase.prototype.createObjectStore;

const REAL_CREATE: CreateObjectStore = IDBDatabase.prototype.createObjectStore;

const SEEDED = 31;

function onCreating(store: string, act: () => void): void {
	IDBDatabase.prototype.createObjectStore = function (
		this: Database,
		name: string,
		options?: IDBObjectStoreParameters,
	): ReturnType<CreateObjectStore> {
		if (store === name) {
			act();
		}

		return REAL_CREATE.call(this, name, options);
	};
}

function diskFull(): never {
	throw new DOMException('the disk is full', 'QuotaExceededError');
}

function configure(): IndexedDbConnection {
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

	TestBed.resetTestingModule();
	TestBed.configureTestingModule({});

	return TestBed.inject(IndexedDbConnection);
}

async function seed(version: number): Promise<void> {
	const database = await openDB('chess-pecker', version, {
		upgrade: (opened, oldVersion, newVersion, transaction) => {
			void Repository.applyMigrations(opened, oldVersion, newVersion, transaction);
		},
	});

	database.close();
}

async function settle(promise: Promise<unknown>): Promise<void> {
	await promise.then(
		() => undefined,
		() => undefined,
	);
}

describe('IndexedDbConnection', () => {
	let connection: IndexedDbConnection;

	const kind = Repository.kindOf(SEEDED, Repository.getLatestVersion());

	beforeEach(() => {
		connection = configure();
	});

	afterEach(() => {
		IDBDatabase.prototype.createObjectStore = REAL_CREATE;
	});

	it('says so when an upgrade fails, and leaves the database where it was', async () => {
		await seed(SEEDED);
		onCreating('position', diskFull);

		await settle(connection.open());

		expect(connection.upgrade()).toEqual({ status: 'failed', kind });

		IDBDatabase.prototype.createObjectStore = REAL_CREATE;

		const database = await openDB('chess-pecker');

		expect(database.version).toBe(SEEDED);

		database.close();
	});

	it('says so when a new database cannot be built either', async () => {
		onCreating('setting', diskFull);

		await settle(connection.open());

		expect(connection.upgrade()).toEqual({ status: 'failed', kind: 'data' });
	});

	it('stays quiet while a new database is built', async () => {
		await connection.open();

		expect(connection.upgrade()).toEqual({ status: 'idle' });
	});

	it('shows the upgrade while it runs', async () => {
		const seen: DatabaseUpgrade[] = [];

		await seed(SEEDED);
		onCreating('position', () => seen.push(connection.upgrade()));

		await connection.open();

		expect(seen).toEqual([{ status: 'running', kind }]);
	});

	it('reports the upgrade once it is written, with nothing dropped', async () => {
		await seed(SEEDED);

		await connection.open();

		expect(connection.upgrade()).toEqual({ status: 'done', kind, droppedFreePlayRuns: 0 });
	});
});
