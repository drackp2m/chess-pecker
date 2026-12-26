import { describe, expect, it } from 'vitest';

import {
	GAME_CREATED,
	GAME_RECEIVED,
	GAME_UPDATED,
	INITIAL_FEN,
	SERVER_GAME,
	gameRow,
	syncGame,
} from '@app/testing/game.harness';
import { GameMapper } from '@app/util/game-mapper';

describe('GameMapper.toNode', () => {
	it('sends a game the server does not have yet by its retry key alone', () => {
		expect(GameMapper.toNode(gameRow())).toEqual({
			clientRef: 'game-1',
			createdAt: GAME_CREATED.toISOString(),
			updatedAt: GAME_UPDATED.toISOString(),
			kind: 'engine',
			playerColor: 'white',
			startFen: INITIAL_FEN,
			record: ['e2e4', 'e7e5'],
			status: 'playing',
			result: null,
			termination: null,
			opponentModel: 'stockfish',
			stockfishElo: 1500,
		});
	});

	it('sends the uuid of a game the server already has', () => {
		const node = GameMapper.toNode(gameRow({ uuid: SERVER_GAME, syncedAt: GAME_UPDATED }));

		expect(node).toMatchObject({ uuid: SERVER_GAME, clientRef: 'game-1' });
	});

	it('leaves out what only this device uses to show the game', () => {
		const node = GameMapper.toNode(gameRow({ orientation: 'black', showAnalysis: true }));

		expect(node).not.toHaveProperty('orientation');
		expect(node).not.toHaveProperty('showAnalysis');
	});

	it('sends no colour for an imported game, which nobody here played', () => {
		expect(GameMapper.toNode(gameRow({ kind: 'imported' })).playerColor).toBeNull();
	});

	it('sends the times of an imported game', () => {
		const node = GameMapper.toNode(gameRow({ kind: 'imported', elapsedMs: [2_000, 5_000] }));

		expect(node.elapsedMs).toEqual([2_000, 5_000]);
	});
});

describe('GameMapper.toRow', () => {
	it('writes the server game sealed, looked at from the side it was played', () => {
		expect(GameMapper.toRow(syncGame({ playerColor: 'black' }))).toEqual({
			uuid: SERVER_GAME,
			clientRef: 'game-1',
			kind: 'engine',
			startFen: INITIAL_FEN,
			record: ['e2e4', 'e7e5'],
			status: 'playing',
			result: null,
			termination: null,
			playerColor: 'black',
			orientation: 'black',
			showAnalysis: undefined,
			opponentModel: 'stockfish',
			stockfishElo: 1500,
			createdAt: GAME_CREATED,
			updatedAt: GAME_UPDATED,
			syncedAt: new Date(GAME_RECEIVED),
		});
	});

	it('keeps how the game here was looked at', () => {
		const local = gameRow({ orientation: 'black', showAnalysis: true });

		expect(GameMapper.toRow(syncGame(), local)).toMatchObject({
			orientation: 'black',
			showAnalysis: true,
		});
	});

	it('looks at an imported game from the white side', () => {
		const row = GameMapper.toRow(syncGame({ kind: 'imported', playerColor: null }));

		expect(row).toMatchObject({ playerColor: 'white', orientation: 'white' });
	});

	it('keeps the times that come from the server', () => {
		const row = GameMapper.toRow(syncGame({ kind: 'imported', elapsedMs: [2_000, 5_000] }));

		expect(row.elapsedMs).toEqual([2_000, 5_000]);
	});

	it('keeps the ending of a game that is over', () => {
		const row = GameMapper.toRow(
			syncGame({ status: 'over', result: '0-1', termination: 'resignation' }),
		);

		expect(row).toMatchObject({ status: 'over', result: '0-1', termination: 'resignation' });
	});
});
