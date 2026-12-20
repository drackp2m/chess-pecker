import { inject } from '@angular/core';
import {
	DBSchema,
	IDBPDatabase,
	IDBPObjectStore,
	IDBPTransaction,
	IndexKey,
	IndexNames,
	StoreKey,
	StoreNames,
	StoreValue,
} from 'idb';

import { IndexedDbConnection, abortTransaction } from '@app/repository/indexed-db.connection';

export type TransactionMode = 'readonly' | 'readwrite';

type IndexedDbTransaction<T extends DBSchema, M extends IDBTransactionMode> = IDBPTransaction<
	T,
	StoreNames<T>[],
	M
>;

type Hydrate<T extends DBSchema> = <K extends StoreNames<T>>(
	storeName: K,
	value: StoreValue<T, K>,
) => StoreValue<T, K>;

type IndexQuery<T extends DBSchema, K extends StoreNames<T>, I extends IndexNames<T, K>> =
	IndexKey<T, K, I> | IDBKeyRange;

type StoreQuery<T extends DBSchema, K extends StoreNames<T>> = StoreKey<T, K> | IDBKeyRange;

export class RepositoryTable<
	T extends DBSchema,
	K extends StoreNames<T>,
	M extends TransactionMode,
> {
	constructor(
		private readonly store: IDBPObjectStore<T, StoreNames<T>[], K, M>,
		private readonly hydrate: (value: StoreValue<T, K>) => StoreValue<T, K>,
	) {}

	async find(key: StoreQuery<T, K>): Promise<StoreValue<T, K> | undefined> {
		return this.hydrated(await this.store.get(key));
	}

	async findBy<I extends IndexNames<T, K>>(
		indexName: I,
		value: IndexQuery<T, K, I>,
	): Promise<StoreValue<T, K> | undefined> {
		return this.hydrated(await this.store.index(indexName).get(value));
	}

	async list(query?: StoreQuery<T, K> | null, count?: number): Promise<StoreValue<T, K>[]> {
		const values = await this.store.getAll(query, count);

		return values.map((value) => this.hydrate(value));
	}

	async listBy<I extends IndexNames<T, K>>(
		indexName: I,
		value?: IndexQuery<T, K, I> | null,
		count?: number,
	): Promise<StoreValue<T, K>[]> {
		const values = await this.store.index(indexName).getAll(value, count);

		return values.map((stored) => this.hydrate(stored));
	}

	async count(query?: StoreQuery<T, K> | null): Promise<number> {
		return this.store.count(query);
	}

	async countBy<I extends IndexNames<T, K>>(
		indexName: I,
		value?: IndexQuery<T, K, I> | null,
	): Promise<number> {
		return this.store.index(indexName).count(value);
	}

	async upsert(
		this: RepositoryTable<T, K, 'readwrite'>,
		value: StoreValue<T, K>,
	): Promise<StoreValue<T, K>> {
		await this.store.put(value);

		return value;
	}

	async upsertMany(
		this: RepositoryTable<T, K, 'readwrite'>,
		values: readonly StoreValue<T, K>[],
	): Promise<StoreValue<T, K>[]> {
		await Promise.all(values.map((value) => this.store.put(value)));

		return [...values];
	}

	async update(
		this: RepositoryTable<T, K, 'readwrite'>,
		key: StoreKey<T, K>,
		change: (current: StoreValue<T, K>) => StoreValue<T, K>,
	): Promise<StoreValue<T, K> | undefined> {
		const current = await this.find(key);

		return undefined === current ? undefined : this.upsert(change(current));
	}

	async delete(this: RepositoryTable<T, K, 'readwrite'>, key: StoreQuery<T, K>): Promise<void> {
		await this.store.delete(key);
	}

	async deleteMany(
		this: RepositoryTable<T, K, 'readwrite'>,
		keys: readonly StoreKey<T, K>[],
	): Promise<void> {
		await Promise.all(keys.map((key) => this.store.delete(key)));
	}

	async clear(this: RepositoryTable<T, K, 'readwrite'>): Promise<void> {
		await this.store.clear();
	}

	private hydrated(value: StoreValue<T, K> | undefined): StoreValue<T, K> | undefined {
		return undefined === value ? undefined : this.hydrate(value);
	}
}

export class RepositoryTransaction<T extends DBSchema, M extends TransactionMode> {
	constructor(
		private readonly transaction: IndexedDbTransaction<T, M>,
		private readonly hydrate: Hydrate<T>,
	) {}

	table<K extends StoreNames<T>>(storeName: K): RepositoryTable<T, K, M> {
		return new RepositoryTable(this.transaction.objectStore(storeName), (value) =>
			this.hydrate(storeName, value),
		);
	}
}

/**
 * Data access over IndexedDB. A transaction commits as soon as its microtask queue drains,
 * so one cannot be kept in a field: `transaction` is the only way to span operations.
 */
export class GenericRepository<T extends DBSchema> {
	private readonly connection = inject(IndexedDbConnection);

	readonly isUpgradeBlocked = this.connection.isUpgradeBlocked;

	/**
	 * Runs several operations as one unit. The callback may only await database requests, or
	 * the transaction commits early and the next request throws.
	 */
	async transaction<R, M extends TransactionMode>(
		storeNames: StoreNames<T>[],
		mode: M,
		operation: (transaction: RepositoryTransaction<T, M>) => Promise<R>,
	): Promise<R> {
		const database = await this.getDatabase();
		const transaction = database.transaction(storeNames, mode);
		const hydrate: Hydrate<T> = (storeName, value) => this.hydrate(storeName, value);
		let result: R;

		try {
			result = await operation(new RepositoryTransaction(transaction, hydrate));
		} catch (error) {
			void transaction.done.catch(() => undefined);
			abortTransaction(transaction);

			throw error;
		}

		await transaction.done;

		return result;
	}

	async find<K extends StoreNames<T>>(
		storeName: K,
		key: StoreQuery<T, K>,
	): Promise<StoreValue<T, K> | undefined> {
		return this.transaction([storeName], 'readonly', (transaction) =>
			transaction.table(storeName).find(key),
		);
	}

	async findBy<K extends StoreNames<T>, I extends IndexNames<T, K>>(
		storeName: K,
		indexName: I,
		value: IndexQuery<T, K, I>,
	): Promise<StoreValue<T, K> | undefined> {
		return this.transaction([storeName], 'readonly', (transaction) =>
			transaction.table(storeName).findBy(indexName, value),
		);
	}

	async list<K extends StoreNames<T>>(storeName: K): Promise<StoreValue<T, K>[]> {
		return this.transaction([storeName], 'readonly', (transaction) =>
			transaction.table(storeName).list(),
		);
	}

	async listBy<K extends StoreNames<T>, I extends IndexNames<T, K>>(
		storeName: K,
		indexName: I,
		value?: IndexQuery<T, K, I> | null,
	): Promise<StoreValue<T, K>[]> {
		return this.transaction([storeName], 'readonly', (transaction) =>
			transaction.table(storeName).listBy(indexName, value),
		);
	}

	async count(storeName: StoreNames<T>): Promise<number> {
		return this.transaction([storeName], 'readonly', (transaction) =>
			transaction.table(storeName).count(),
		);
	}

	async countBy<K extends StoreNames<T>, I extends IndexNames<T, K>>(
		storeName: K,
		indexName: I,
		value?: IndexQuery<T, K, I> | null,
	): Promise<number> {
		return this.transaction([storeName], 'readonly', (transaction) =>
			transaction.table(storeName).countBy(indexName, value),
		);
	}

	async upsert<K extends StoreNames<T>>(
		storeName: K,
		value: StoreValue<T, K>,
	): Promise<StoreValue<T, K>> {
		return this.transaction([storeName], 'readwrite', async (transaction) => {
			try {
				return await transaction.table(storeName).upsert(value);
			} catch (error) {
				throw new Error(`Error writing data in \`${storeName as string}\``, { cause: error });
			}
		});
	}

	/** One transaction for the whole batch, so importing many rows stays a single commit. */
	async upsertMany<K extends StoreNames<T>>(
		storeName: K,
		values: readonly StoreValue<T, K>[],
	): Promise<StoreValue<T, K>[]> {
		return this.transaction([storeName], 'readwrite', async (transaction) => {
			try {
				return await transaction.table(storeName).upsertMany(values);
			} catch (error) {
				throw new Error(
					`Error writing ${values.length.toString()} rows in \`${storeName as string}\``,
					{ cause: error },
				);
			}
		});
	}

	async update<K extends StoreNames<T>>(
		storeName: K,
		key: StoreKey<T, K>,
		change: (current: StoreValue<T, K>) => StoreValue<T, K>,
	): Promise<StoreValue<T, K> | undefined> {
		return this.transaction([storeName], 'readwrite', (transaction) =>
			transaction.table(storeName).update(key, change),
		);
	}

	async delete<K extends StoreNames<T>>(storeName: K, key: StoreQuery<T, K>): Promise<void> {
		await this.transaction([storeName], 'readwrite', (transaction) =>
			transaction.table(storeName).delete(key),
		);
	}

	async clear(storeName: StoreNames<T>): Promise<void> {
		await this.transaction([storeName], 'readwrite', (transaction) =>
			transaction.table(storeName).clear(),
		);
	}

	/**
	 * Turns a stored record back into what the caller reads. IndexedDB structured-clones on
	 * write, so a repository holding class instances overrides this to rebuild them.
	 */
	protected hydrate<K extends StoreNames<T>>(
		_storeName: K,
		value: StoreValue<T, K>,
	): StoreValue<T, K> {
		return value;
	}

	private async getDatabase(): Promise<IDBPDatabase<T>> {
		const database = await this.connection.open();

		return database as IDBPDatabase<T>;
	}
}
