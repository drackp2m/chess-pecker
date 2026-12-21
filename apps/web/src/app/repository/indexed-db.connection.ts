import { Injectable, signal } from '@angular/core';
import { IDBPDatabase, IDBPTransaction, StoreNames, openDB } from 'idb';

import { DatabaseUpgrade } from '@app/definition/database-upgrade.type';
import { Repository } from '@app/util/repository';

type VersionChange = IDBPTransaction<unknown, StoreNames<unknown>[], 'versionchange'>;

/** Aborting a transaction that already settled throws; that case is not an error. */
export function abortTransaction(transaction: Pick<IDBTransaction, 'abort'>): void {
	try {
		transaction.abort();
	} catch {
		return;
	}
}

@Injectable({
	providedIn: 'root',
})
export class IndexedDbConnection {
	private readonly dbName = 'chess-pecker';
	private readonly blockedUpgrade = signal(false);
	private readonly upgradeState = signal<DatabaseUpgrade>({ status: 'idle' });

	readonly isUpgradeBlocked = this.blockedUpgrade.asReadonly();
	readonly upgrade = this.upgradeState.asReadonly();

	/** Opened on first use and reopened if the browser drops the connection. */
	private database: Promise<IDBPDatabase> | undefined;

	open(): Promise<IDBPDatabase> {
		const opened = this.database;

		if (undefined !== opened) {
			return opened;
		}

		const connection = this.connect().catch((error: unknown) => {
			// A failed open is not cached: a later attempt may well succeed, and leaving
			// a rejected promise in the field would fail every future call with it.
			this.database = undefined;

			throw new Error(`Could not open the \`${this.dbName}\` database`, { cause: error });
		});

		this.database = connection;

		return connection;
	}

	private async connect(): Promise<IDBPDatabase> {
		let migrations: Promise<void> | undefined;

		const opening = openDB(this.dbName, Repository.getLatestVersion(), {
			upgrade: (database, oldVersion, newVersion, transaction) => {
				migrations = this.migrate(database, oldVersion, newVersion, transaction);

				void migrations.catch(() => undefined);
			},

			// Another tab still holds an older version open, so the upgrade cannot run.
			blocked: (currentVersion, blockedVersion) => {
				this.blockedUpgrade.set(true);

				console.warn(
					`IndexedDB upgrade from ${currentVersion.toString()} to ${String(blockedVersion)} is blocked by another tab.`,
				);
			},

			// This tab holds the version another one is trying to upgrade past. Letting
			// go unblocks it; this connection reopens on its next use.
			blocking: (_currentVersion, _blockedVersion, event) => {
				(event.target as IDBDatabase | null)?.close();
				this.database = undefined;
			},

			// The browser dropped the connection (storage eviction, a crashed backend).
			terminated: () => {
				this.database = undefined;
			},
		});

		try {
			return await opening;
		} finally {
			this.blockedUpgrade.set(false);

			await migrations;
		}
	}

	private async migrate(
		database: IDBPDatabase,
		oldVersion: number,
		newVersion: number | null,
		transaction: VersionChange,
	): Promise<void> {
		const kind = Repository.kindOf(oldVersion, newVersion);
		const isFresh = 0 === oldVersion;

		if (!isFresh) {
			this.upgradeState.set({ status: 'running', kind });
		}

		try {
			const report = await Repository.applyMigrations(
				database,
				oldVersion,
				newVersion,
				transaction,
			);

			await transaction.done;

			if (!isFresh) {
				this.upgradeState.set({ status: 'done', kind, ...report });
			}
		} catch (error) {
			void transaction.done.catch(() => undefined);
			abortTransaction(transaction);
			this.upgradeState.set({ status: 'failed', kind });

			throw error;
		}
	}
}
