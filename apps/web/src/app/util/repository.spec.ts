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

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { LocalDataRepository, pendingTable } from '@app/repository/local-data.repository';
import { Repository } from '@app/util/repository';

type Database = typeof IDBDatabase.prototype;

type CreateObjectStore = typeof IDBDatabase.prototype.createObjectStore;

const REAL_CREATE: CreateObjectStore = IDBDatabase.prototype.createObjectStore;

function failCreating(store: string): void {
	IDBDatabase.prototype.createObjectStore = function (
		this: Database,
		name: string,
		options?: IDBObjectStoreParameters,
	): ReturnType<CreateObjectStore> {
		if (store === name) {
			throw new DOMException('the disk is full', 'QuotaExceededError');
		}

		return REAL_CREATE.call(this, name, options);
	};
}

interface Explained {
	readonly message: string;
	readonly cause?: unknown;
}

function isExplained(value: unknown): value is Explained {
	return 'object' === typeof value && null !== value && 'message' in value;
}

function chain(error: unknown): string[] {
	const messages: string[] = [];

	for (let current: unknown = error; isExplained(current); current = current.cause) {
		messages.push(current.message);
	}

	return messages;
}

async function reasonOf(promise: Promise<unknown>): Promise<unknown> {
	return promise.then(
		() => undefined,
		(reason: unknown) => reason,
	);
}

function configure(): LocalDataRepository {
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

	return TestBed.inject(LocalDataRepository);
}

describe('the migrations that open the database', () => {
	let repository: LocalDataRepository;

	beforeEach(() => {
		repository = configure();
	});

	afterEach(() => {
		IDBDatabase.prototype.createObjectStore = REAL_CREATE;
	});

	it('opens when every migration goes through', async () => {
		await expect(repository.list('training')).resolves.toEqual([]);
	});

	it('names the migration that blew up, and why', async () => {
		failCreating('setting');

		const failure = await reasonOf(repository.list('training'));

		expect(chain(failure)).toEqual([
			'Could not open the `chess-pecker` database',
			'IndexedDB migration v1 failed: create setting store',
			'the disk is full',
		]);
	});

	it('names the migration whatever its place in the queue', async () => {
		failCreating('attemptDraft');

		const failure = await reasonOf(repository.list('training'));

		expect(chain(failure)[1]).toContain('IndexedDB migration v15 failed');
	});

	it('indexes clientRef in the five sync stores', async () => {
		const lookups = await repository.transaction([...SYNC_ENTITIES], 'readonly', (transaction) =>
			Promise.allSettled(
				SYNC_ENTITIES.map((entity) => pendingTable(transaction, entity).findBy('clientRef', 'x')),
			),
		);
		const missing = SYNC_ENTITIES.filter((_entity, index) => 'rejected' === lookups[index]?.status);

		expect(missing).toEqual([]);
	});

	it('applies no migration past the version it is asked to open', async () => {
		const database = await openDB('chess-pecker', 26, {
			upgrade: (opened, oldVersion, newVersion, transaction) => {
				void Repository.applyMigrations(opened, oldVersion, newVersion, transaction);
			},
		});

		expect(database.objectStoreNames.contains('cycleItem')).toBe(true);

		database.close();
	});

	it('does not cache the connection it could not open', async () => {
		failCreating('setting');

		await reasonOf(repository.list('training'));

		IDBDatabase.prototype.createObjectStore = REAL_CREATE;

		await expect(repository.list('training')).resolves.toEqual([]);
	});
});

describe('what kind of upgrade is about to run', () => {
	it('calls it a structure upgrade when every migration only builds stores and indexes', () => {
		expect(Repository.kindOf(31, 32)).toBe('schema');
	});

	it('calls it a data migration as soon as one of them touches the rows', () => {
		expect(Repository.kindOf(30, 32)).toBe('data');
	});
});
