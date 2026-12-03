import { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { SyncGame } from '@chesspecker/api-definitions';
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

import { GameRow } from '@app/repository/definition/game-schema.interface';
import { GameRepository } from '@app/repository/game.repository';

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const GAME_CREATED = new Date('2026-12-01T09:00:00.000Z');

export const GAME_UPDATED = new Date('2026-12-02T18:00:00.000Z');

export const GAME_RECEIVED = '2026-12-02T19:00:00.000Z';

export const SERVER_GAME = '0b3e9d2c-5f1a-4c7e-9a8b-1d2e3f4a5b6c';

export function gameRow(over: Partial<GameRow> = {}): GameRow {
	return {
		uuid: 'game-1',
		clientRef: 'game-1',
		kind: 'engine',
		startFen: INITIAL_FEN,
		record: ['e2e4', 'e7e5'],
		moves: ['e2e4', 'e7e5'],
		status: 'playing',
		result: null,
		termination: null,
		playerColor: 'white',
		orientation: 'white',
		showAnalysis: undefined,
		opponentModel: 'stockfish',
		stockfishElo: 1500,
		createdAt: GAME_CREATED,
		updatedAt: GAME_UPDATED,
		pendingSince: GAME_UPDATED,
		...over,
	} as GameRow;
}

export function syncGame(over: Partial<SyncGame> = {}): SyncGame {
	return {
		uuid: SERVER_GAME,
		clientRef: 'game-1',
		kind: 'engine',
		playerColor: 'white',
		startFen: INITIAL_FEN,
		record: ['e2e4', 'e7e5'],
		moves: ['e2e4', 'e7e5'],
		status: 'playing',
		result: null,
		termination: null,
		opponentModel: 'stockfish',
		stockfishElo: 1500,
		createdAt: GAME_CREATED.toISOString(),
		updatedAt: GAME_UPDATED.toISOString(),
		receivedAt: GAME_RECEIVED,
		...over,
	};
}

export function configureGameDatabase(providers: Provider[] = []): GameRepository {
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

	TestBed.configureTestingModule({ providers });

	return TestBed.inject(GameRepository);
}

export async function seedGames(
	repository: GameRepository,
	rows: readonly GameRow[],
): Promise<void> {
	await repository.upsertMany('game', [...rows]);
}
