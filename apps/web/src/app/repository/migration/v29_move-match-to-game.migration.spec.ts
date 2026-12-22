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

import { AppSchema, AppSchemaV28 } from '@app/repository/definition/app-schema.interface';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { CURRENT_MATCH, MatchRow } from '@app/repository/definition/match-schema.interface';
import { Repository } from '@app/util/repository';

const INITIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const BLACK_TO_MOVE = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

const UPDATED = new Date('2026-11-30T18:00:00.000Z');

function match(over: Partial<MatchRow> = {}): MatchRow {
	return {
		id: CURRENT_MATCH,
		startFen: INITIAL,
		moves: ['e2e4', 'e7e5'],
		playerColor: 'white',
		opponentModel: 'stockfish',
		stockfishElo: 1500,
		showAnalysis: false,
		orientation: 'black',
		status: 'playing',
		updatedAt: UPDATED,
		...over,
	};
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

async function seedV28(row: MatchRow | undefined): Promise<void> {
	const database = await openDB<AppSchemaV28>('chess-pecker', 28, {
		upgrade: (opened, oldVersion, newVersion, transaction) => {
			void Repository.applyMigrations(opened, oldVersion, newVersion, transaction);
		},
	});

	if (undefined !== row) {
		await database.put('match', row);
	}

	database.close();
}

async function migrate(row: MatchRow | undefined): Promise<IDBPDatabase<AppSchema>> {
	installIndexedDb();

	await seedV28(row);

	return openDB<AppSchema>('chess-pecker', 29, {
		upgrade: (database, oldVersion, newVersion, transaction) => {
			void Repository.applyMigrations(database, oldVersion, newVersion, transaction);
		},
	});
}

async function onlyGame(row: MatchRow): Promise<GameRow | undefined> {
	const games = await (await migrate(row)).getAll('game');

	expect(games).toHaveLength(1);

	return games[0];
}

describe('v29, every game in a row of its own', () => {
	it('creates no game on a device that never played', async () => {
		const database = await migrate(undefined);

		await expect(database.count('game')).resolves.toBe(0);
	});

	it('creates no game from a board still waiting for a side to be chosen', async () => {
		const database = await migrate(match({ moves: [], status: 'idle' }));

		await expect(database.count('game')).resolves.toBe(0);
	});

	it('keeps a game being played, against the machine, as it was left', async () => {
		const game = await onlyGame(match());

		expect(game).toEqual({
			uuid: expect.any(String),
			kind: 'engine',
			startFen: INITIAL,
			record: ['e2e4', 'e7e5'],
			status: 'playing',
			result: null,
			termination: null,
			playerColor: 'white',
			orientation: 'black',
			showAnalysis: false,
			opponentModel: 'stockfish',
			stockfishElo: 1500,
			createdAt: UPDATED,
			updatedAt: UPDATED,
		});
	});

	it('finds it again by its uuid', async () => {
		const database = await migrate(match());
		const [game] = await database.getAll('game');

		await expect(database.get('game', game?.uuid ?? '')).resolves.toEqual(game);
	});

	it('gives the win to white when black is mated', async () => {
		const game = await onlyGame(
			match({ moves: ['e2e4', 'f7f6', 'd2d4', 'g7g5', 'd1h5'], status: 'checkmate' }),
		);

		expect(game).toMatchObject({ status: 'over', result: '1-0', termination: 'checkmate' });
	});

	it('gives the win to black when white is mated', async () => {
		const game = await onlyGame(
			match({ moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], status: 'checkmate' }),
		);

		expect(game).toMatchObject({ status: 'over', result: '0-1', termination: 'checkmate' });
	});

	it('counts the moves from the side to move in the position it started from', async () => {
		const game = await onlyGame(
			match({ startFen: BLACK_TO_MOVE, moves: ['e7e5'], status: 'checkmate' }),
		);

		expect(game).toMatchObject({ result: '0-1' });
	});

	it('gives the win to the machine when the player resigned', async () => {
		const game = await onlyGame(match({ playerColor: 'black', status: 'resigned' }));

		expect(game).toMatchObject({ status: 'over', result: '1-0', termination: 'resignation' });
	});

	it.each([
		['stalemate', 'stalemate'],
		['agreed', 'agreement'],
	] as const)('splits a %s game as drawn, ended by %s', async (status, termination) => {
		const game = await onlyGame(match({ status }));

		expect(game).toMatchObject({ status: 'over', result: '1/2-1/2', termination });
	});

	it.each([
		['insufficient-material', '4k3/8/8/8/8/8/8/4K3 w - - 0 1', []],
		['fifty-move', '4k3/8/8/8/8/8/8/R3K3 w - - 99 80', ['a1a2']],
		[
			'threefold-repetition',
			INITIAL,
			['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8'],
		],
	] as const)('replays a drawn game to name its cause: %s', async (termination, fen, moves) => {
		const game = await onlyGame(match({ startFen: fen, moves, status: 'draw' }));

		expect(game).toMatchObject({ status: 'over', result: '1/2-1/2', termination });
	});

	it('keeps playing a drawn game whose moves no longer reach a draw', async () => {
		const game = await onlyGame(match({ status: 'draw' }));

		expect(game).toMatchObject({ status: 'playing', result: null, termination: null });
	});

	it('drops the store that held the one game', async () => {
		(await migrate(match())).close();

		const database = await openDB('chess-pecker');

		expect(database.objectStoreNames.contains('match')).toBe(false);

		database.close();
	});
});
