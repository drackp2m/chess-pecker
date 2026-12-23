import type { GameDetail, PositionDetail } from '@chesspecker/api-definitions';
import { describe, expect, it } from 'vitest';

import {
	AFTER_E4_E5,
	GAME_CREATED,
	GAME_UPDATED,
	INITIAL_FEN,
	gameRow,
	positionRow,
} from '@app/testing/game.harness';
import { LineageMapper } from '@app/util/lineage-mapper';

const GAME: GameDetail = {
	uuid: 'friend-game',
	createdAt: GAME_CREATED.toISOString(),
	kind: 'friend',
	white: { kind: 'user', user: { uuid: 'uuid-ada', username: 'ada', avatar: null } },
	black: { kind: 'anonymous' },
	startFen: INITIAL_FEN,
	record: ['e2e4', 'e7e5'],
	status: 'over',
	result: '1-0',
	termination: 'resignation',
};

const POSITION: PositionDetail = {
	uuid: 'friend-position',
	createdAt: GAME_UPDATED.toISOString(),
	fen: AFTER_E4_E5,
	owner: { kind: 'anonymous' },
};

describe('LineageMapper.ofGameRow', () => {
	it('puts nobody of this device in an imported game, whatever side it is looked at from', () => {
		const row = gameRow({ kind: 'imported', whiteLabel: 'Carlsen', blackLabel: 'Caruana' });

		expect(LineageMapper.ofGameRow(row)).toMatchObject({
			white: { kind: 'label', label: 'Carlsen' },
			black: { kind: 'label', label: 'Caruana' },
		});
	});

	it('leaves without a name whoever the imported game does not name', () => {
		expect(LineageMapper.ofGameRow(gameRow({ kind: 'imported' }))).toMatchObject({
			white: { kind: 'label', label: null },
			black: { kind: 'label', label: null },
		});
	});

	it.each([
		['white', { kind: 'self' }, { kind: 'label', label: null }],
		['black', { kind: 'label', label: null }, { kind: 'self' }],
	] as const)('sits the player of this device on the %s side', (playerColor, white, black) => {
		expect(LineageMapper.ofGameRow(gameRow({ playerColor }))).toMatchObject({ white, black });
	});

	it('counts the moves left standing, not the steps nor what was taken back', () => {
		const row = gameRow({ record: ['e2e4', 'e7e5', 'g1f3', -2, 'c7c5', -1, 1] });

		expect(LineageMapper.ofGameRow(row).moveCount).toBe(2);
	});

	it('leaves out the engine of a game that had none', () => {
		const { opponentModel, stockfishElo, ...row } = gameRow({ kind: 'local' });

		expect([opponentModel, stockfishElo]).toEqual(['stockfish', 1500]);

		const view = LineageMapper.ofGameRow(row);

		expect(view).not.toHaveProperty('opponentModel');
		expect(view).not.toHaveProperty('stockfishElo');
	});

	it('reads a whole game of the device', () => {
		const row = gameRow({ status: 'over', result: '0-1', termination: 'checkmate' });

		expect(LineageMapper.ofGameRow(row)).toEqual({
			entity: 'game',
			uuid: 'game-1',
			createdAt: GAME_CREATED,
			kind: 'engine',
			white: { kind: 'self' },
			black: { kind: 'label', label: null },
			status: 'over',
			result: '0-1',
			moveCount: 2,
			opponentModel: 'stockfish',
			stockfishElo: 1500,
		});
	});
});

describe('LineageMapper.ofGameDetail', () => {
	it('names the players as the server did', () => {
		expect(LineageMapper.ofGameDetail(GAME)).toEqual({
			entity: 'game',
			uuid: 'friend-game',
			createdAt: GAME_CREATED,
			kind: 'friend',
			white: GAME.white,
			black: { kind: 'anonymous' },
			status: 'over',
			result: '1-0',
			moveCount: 2,
		});
	});

	it('keeps the engine the game was played against', () => {
		const view = LineageMapper.ofGameDetail({
			...GAME,
			kind: 'engine',
			opponentModel: 'stockfish',
			stockfishElo: 1800,
		});

		expect(view).toMatchObject({ opponentModel: 'stockfish', stockfishElo: 1800 });
	});
});

describe('LineageMapper.ofPositionRow', () => {
	it('takes a position with no game behind for one that was never linked', () => {
		const view = LineageMapper.ofPositionRow(positionRow());

		expect(view).toEqual({
			entity: 'position',
			uuid: 'position-1',
			createdAt: GAME_UPDATED,
			fen: AFTER_E4_E5,
			owner: { kind: 'self' },
			isLinked: false,
			isExplored: false,
		});
		expect(view).not.toHaveProperty('title');
	});

	it('takes for linked a position saved before the first move', () => {
		const row = positionRow({ sourceGameUuid: 'game-1', sourceAt: 0 });

		expect(LineageMapper.ofPositionRow(row)).toMatchObject({ isLinked: true, isExplored: false });
	});

	it('still takes for linked a position whose game is gone', () => {
		expect(LineageMapper.ofPositionRow(positionRow({ sourceAt: 2 })).isLinked).toBe(true);
	});

	it('says a position was reached exploring only when there are moves of its own', () => {
		const row = positionRow({ sourceGameUuid: 'game-1', sourceAt: 2, sourceMoves: [] });

		expect(LineageMapper.ofPositionRow(row).isExplored).toBe(false);
		expect(LineageMapper.ofPositionRow({ ...row, sourceMoves: ['g1f3'] }).isExplored).toBe(true);
	});

	it('keeps the title', () => {
		expect(LineageMapper.ofPositionRow(positionRow({ title: 'Italiana' })).title).toBe('Italiana');
	});
});

describe('LineageMapper.ofPositionDetail', () => {
	it('knows nothing of the source when it was not told', () => {
		const view = LineageMapper.ofPositionDetail(POSITION);

		expect(view).toEqual({
			entity: 'position',
			uuid: 'friend-position',
			createdAt: GAME_UPDATED,
			fen: AFTER_E4_E5,
			owner: { kind: 'anonymous' },
			isLinked: false,
			isExplored: false,
		});
		expect(view).not.toHaveProperty('title');
	});

	it('takes the title and the source it is given', () => {
		const view = LineageMapper.ofPositionDetail(
			{ ...POSITION, title: 'Italiana' },
			{ sourceAt: 2, sourceMoves: ['g1f3'] },
		);

		expect(view).toMatchObject({ title: 'Italiana', isLinked: true, isExplored: true });
	});
});

describe('LineageMapper.ofLink', () => {
	it('opens a game through the link it was reached by', () => {
		expect(LineageMapper.ofLink({ entity: 'game', game: GAME }, 'position-1')).toEqual({
			...LineageMapper.ofGameDetail(GAME),
			via: 'position-1',
		});
	});

	it('opens a position through the link it was reached by, with its own source', () => {
		const step = LineageMapper.ofLink(
			{ entity: 'position', position: POSITION, sourceAt: 1, sourceMoves: ['c7c5'] },
			'game-1',
		);

		expect(step).toMatchObject({
			entity: 'position',
			uuid: 'friend-position',
			via: 'game-1',
			isLinked: true,
			isExplored: true,
		});
	});
});
