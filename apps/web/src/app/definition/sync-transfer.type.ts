export interface SyncPull<Row> {
	readonly rows: readonly Row[];
	readonly isChanged: boolean;
}

export interface SyncPush<Row> {
	readonly settled: readonly Row[];
	readonly isChanged: boolean;
}
