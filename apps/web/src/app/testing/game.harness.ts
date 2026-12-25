import { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type {
	GameDetail,
	LiveGame,
	PositionDetail,
	SyncFriendGame,
	SyncGame,
	SyncPosition,
} from '@chesspecker/api-definitions';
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

import {
	FinishedFriendGameRow,
	FriendGameRow,
	OngoingFriendGameRow,
} from '@app/repository/definition/friend-game-schema.interface';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { FriendGameRepository } from '@app/repository/friend-game.repository';
import { GameRepository } from '@app/repository/game.repository';
import { PositionRepository } from '@app/repository/position.repository';

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const GAME_CREATED = new Date('2026-12-01T09:00:00.000Z');

export const GAME_UPDATED = new Date('2026-12-02T18:00:00.000Z');

export const GAME_RECEIVED = '2026-12-02T19:00:00.000Z';

export const SERVER_GAME = '0b3e9d2c-5f1a-4c7e-9a8b-1d2e3f4a5b6c';

export const SERVER_POSITION = '5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a';

export const AFTER_E4_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2';

export function gameRow(over: Partial<GameRow> = {}): GameRow {
	return {
		uuid: 'game-1',
		clientRef: 'game-1',
		kind: 'engine',
		startFen: INITIAL_FEN,
		record: ['e2e4', 'e7e5'],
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

export function positionRow(over: Partial<PositionRow> = {}): PositionRow {
	return {
		uuid: 'position-1',
		clientRef: 'position-1',
		fen: AFTER_E4_E5,
		visibility: null,
		createdAt: GAME_UPDATED,
		updatedAt: GAME_UPDATED,
		pendingSince: GAME_UPDATED,
		...over,
	};
}

export function syncPosition(over: Partial<SyncPosition> = {}): SyncPosition {
	return {
		uuid: SERVER_POSITION,
		clientRef: 'position-1',
		fen: AFTER_E4_E5,
		visibility: null,
		createdAt: GAME_UPDATED.toISOString(),
		updatedAt: GAME_UPDATED.toISOString(),
		receivedAt: GAME_RECEIVED,
		...over,
	};
}

export function gameDetail(over: Partial<GameDetail> = {}): GameDetail {
	return {
		uuid: SERVER_GAME,
		createdAt: GAME_CREATED.toISOString(),
		kind: 'engine',
		white: { kind: 'user', user: { uuid: 'uuid-ada', username: 'ada', avatar: null } },
		black: { kind: 'label', label: null },
		startFen: INITIAL_FEN,
		record: ['e2e4', 'e7e5'],
		status: 'playing',
		result: null,
		termination: null,
		opponentModel: 'stockfish',
		stockfishElo: 1500,
		...over,
	};
}

export function liveGame(over: Partial<LiveGame> = {}): LiveGame {
	return {
		uuid: SERVER_GAME,
		white: { uuid: 'uuid-ada', username: 'ada' },
		black: { uuid: 'uuid-bob', username: 'bob' },
		startFen: INITIAL_FEN,
		timeControl: '600',
		record: [],
		elapsedMs: [],
		explorations: [],
		nowMs: 0,
		status: 'playing',
		result: null,
		termination: null,
		drawOffer: null,
		pendingUndo: null,
		presence: {
			white: { state: 'here', claimAtMs: null },
			black: { state: 'here', claimAtMs: null },
		},
		createdAt: GAME_CREATED.toISOString(),
		updatedAt: GAME_UPDATED.toISOString(),
		...over,
	};
}

export function syncFriendGame(over: Partial<SyncFriendGame> = {}): SyncFriendGame {
	return {
		uuid: SERVER_GAME,
		white: { uuid: 'uuid-ada', username: 'ada' },
		black: { uuid: 'uuid-bob', username: 'bob' },
		startFen: INITIAL_FEN,
		timeControl: '600',
		record: ['e2e4', 'e7e5'],
		elapsedMs: [2_000, 5_000],
		explorations: [],
		nowMs: 5_000,
		status: 'over',
		result: '1-0',
		termination: 'resignation',
		createdAt: GAME_CREATED.toISOString(),
		updatedAt: GAME_UPDATED.toISOString(),
		receivedAt: GAME_RECEIVED,
		...over,
	};
}

export function friendGameRow(over: Partial<FinishedFriendGameRow> = {}): FinishedFriendGameRow {
	return {
		uuid: SERVER_GAME,
		kind: 'friend',
		white: { uuid: 'uuid-ada', username: 'ada' },
		black: { uuid: 'uuid-bob', username: 'bob' },
		playerColor: 'white',
		startFen: INITIAL_FEN,
		timeControl: '600',
		record: ['e2e4', 'e7e5'],
		elapsedMs: [2_000, 5_000],
		explorations: [],
		nowMs: 5_000,
		status: 'over',
		result: '1-0',
		termination: 'resignation',
		createdAt: GAME_CREATED,
		updatedAt: GAME_UPDATED,
		...over,
	};
}

export function liveGameRow(over: Partial<OngoingFriendGameRow> = {}): OngoingFriendGameRow {
	return {
		uuid: SERVER_GAME,
		kind: 'friend',
		white: { uuid: 'uuid-ada', username: 'ada' },
		black: { uuid: 'uuid-bob', username: 'bob' },
		playerColor: 'white',
		startFen: INITIAL_FEN,
		timeControl: '600',
		record: [],
		elapsedMs: [],
		explorations: [],
		nowMs: 0,
		status: 'playing',
		result: null,
		termination: null,
		createdAt: GAME_CREATED,
		updatedAt: GAME_UPDATED,
		savedAt: GAME_UPDATED,
		...over,
	};
}

export function positionDetail(over: Partial<PositionDetail> = {}): PositionDetail {
	return {
		uuid: SERVER_POSITION,
		createdAt: GAME_UPDATED.toISOString(),
		fen: AFTER_E4_E5,
		owner: { kind: 'user', user: { uuid: 'uuid-ada', username: 'ada', avatar: null } },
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

export async function seedFriendGames(rows: readonly FriendGameRow[]): Promise<void> {
	await TestBed.inject(FriendGameRepository).upsertMany('friendGame', [...rows]);
}

export async function seedPositions(rows: readonly PositionRow[]): Promise<void> {
	await TestBed.inject(PositionRepository).upsertMany('position', [...rows]);
}
