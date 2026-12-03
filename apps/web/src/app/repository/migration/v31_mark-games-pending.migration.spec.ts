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

import { AppSchema, AppSchemaV30 } from '@app/repository/definition/app-schema.interface';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { Repository } from '@app/util/repository';

const INITIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const CREATED = new Date('2026-12-01T09:00:00.000Z');

const UPDATED = new Date('2026-12-02T18:00:00.000Z');

const PENDING = new Date('2026-12-02T19:00:00.000Z');

function game(over: Partial<GameRow> = {}): GameRow {
	return {
		uuid: 'game-1',
		kind: 'engine',
		startFen: INITIAL,
		moves: ['e2e4', 'e7e5'],
		status: 'playing',
		result: null,
		termination: null,
		playerColor: 'white',
		orientation: 'white',
		showAnalysis: undefined,
		opponentModel: 'stockfish',
		stockfishElo: 1500,
		createdAt: CREATED,
		updatedAt: UPDATED,
		...over,
	} as GameRow;
}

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

async function seedV30(rows: readonly GameRow[]): Promise<void> {
	const database = await openDB<AppSchemaV30>('chess-pecker', 30, {
		upgrade: (opened, oldVersion, newVersion, transaction) => {
			void Repository.applyMigrations(opened, oldVersion, newVersion, transaction);
		},
	});

	for (const row of rows) {
		await database.put('game', row);
	}

	database.close();
}

async function migrate(rows: readonly GameRow[]): Promise<IDBPDatabase<AppSchema>> {
	installIndexedDb();

	await seedV30(rows);

	return openDB<AppSchema>('chess-pecker', 31, {
		upgrade: (database, oldVersion, newVersion, transaction) => {
			void Repository.applyMigrations(database, oldVersion, newVersion, transaction);
		},
	});
}

describe('v31, every game waiting to go up', () => {
	it('leaves a game played here waiting to go up, under the uuid it was born with', async () => {
		const database = await migrate([game()]);

		await expect(database.get('game', 'game-1')).resolves.toEqual({
			...game(),
			record: ['e2e4', 'e7e5'],
			clientRef: 'game-1',
			pendingSince: UPDATED,
		});
	});

	it('writes the moves as the record of a game played here', async () => {
		const database = await migrate([game({ kind: 'local', moves: ['d2d4'] })]);

		await expect(database.get('game', 'game-1')).resolves.toMatchObject({ record: ['d2d4'] });
	});

	it('gives no record to an imported game', async () => {
		const database = await migrate([game({ kind: 'imported' })]);

		expect(await database.get('game', 'game-1')).not.toHaveProperty('record');
	});

	it('keeps the record, the retry key and the pending mark a game already had', async () => {
		const record = ['e2e4', 'c7c5', -1, 'e7e5'];
		const database = await migrate([
			game({ record, clientRef: 'born-here', pendingSince: PENDING }),
		]);

		await expect(database.get('game', 'game-1')).resolves.toMatchObject({
			record,
			clientRef: 'born-here',
			pendingSince: PENDING,
		});
	});

	it('finds the games by their retry key and by what is left to push', async () => {
		const database = await migrate([game(), game({ uuid: 'game-2' })]);

		await expect(database.getFromIndex('game', 'clientRef', 'game-2')).resolves.toMatchObject({
			uuid: 'game-2',
		});
		await expect(database.countFromIndex('game', 'pendingSince')).resolves.toBe(2);
		await expect(database.countFromIndex('game', 'rejectedAt')).resolves.toBe(0);
	});
});
