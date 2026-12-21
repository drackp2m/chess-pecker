import { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';

export type MigrationKind = 'data' | 'schema';

export interface MigrationReport {
	readonly droppedFreePlayRuns: number;
}

export interface Migration<T> {
	version: number;
	kind: MigrationKind;
	description: string;
	apply: (props: {
		database: IDBPDatabase<T>;
		oldVersion: number;
		newVersion: number | null;
		transaction: IDBPTransaction<T, StoreNames<T>[], 'versionchange'>;
		report: (report: MigrationReport) => void;
	}) => void | Promise<void>;
}
