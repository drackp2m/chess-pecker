import { AFTER_E4, AFTER_E4_E5, START_FEN, positionNode } from '../../sync/test/game.fixture';

import { checkPosition, checkSource } from './position-check.util';

const GAME_UUID = '5a1f0c2e-8d3b-4f6a-9e7c-2b4d6f8a0c1e';

const OPENING = { startFen: START_FEN, record: ['e2e4', 'e7e5'], moves: ['e2e4', 'e7e5'] };

describe('checkPosition', () => {
	it('takes a position of its own', () => {
		expect(checkPosition(positionNode())).toBeUndefined();
	});

	it('takes a position that names its game and the ply it was saved at', () => {
		expect(
			checkPosition(positionNode({ sourceGameUuid: GAME_UUID, sourcePly: 2 })),
		).toBeUndefined();
	});

	it('refuses a fen that is not a position', () => {
		expect(checkPosition(positionNode({ fen: '8/8/8/8/8/8/8/8 w - - 0 1' }))).toBe(
			'fen is not a valid position',
		);
	});

	it('refuses a game without its ply', () => {
		expect(checkPosition(positionNode({ sourceGameUuid: GAME_UUID }))).toBe(
			'sourceGameUuid and sourcePly go together',
		);
	});

	it('refuses a ply without its game', () => {
		expect(checkPosition(positionNode({ sourcePly: 2 }))).toBe(
			'sourceGameUuid and sourcePly go together',
		);
	});
});

describe('checkSource', () => {
	it('takes the position the game reaches at that ply', () => {
		expect(checkSource(positionNode({ fen: AFTER_E4, sourcePly: 1 }), OPENING)).toBeUndefined();
	});

	it('takes the starting position at ply zero', () => {
		expect(checkSource(positionNode({ fen: START_FEN, sourcePly: 0 }), OPENING)).toBeUndefined();
	});

	it('reads the game along its record, take-backs included', () => {
		const game = {
			startFen: START_FEN,
			record: ['d2d4', -1, 'e2e4', 'e7e5'],
			moves: ['e2e4', 'e7e5'],
		};

		expect(checkSource(positionNode({ fen: AFTER_E4_E5, sourcePly: 2 }), game)).toBeUndefined();
	});

	it('reads an imported game along its moves', () => {
		const game = { startFen: START_FEN, record: null, moves: ['e2e4', 'e7e5'] };

		expect(checkSource(positionNode({ fen: AFTER_E4_E5, sourcePly: 2 }), game)).toBeUndefined();
	});

	it('refuses a ply past the end of the game', () => {
		expect(checkSource(positionNode({ sourcePly: 3 }), OPENING)).toBe(
			'the source game is shorter than sourcePly',
		);
	});

	it('refuses a fen the game does not reach at that ply', () => {
		expect(checkSource(positionNode({ fen: AFTER_E4, sourcePly: 2 }), OPENING)).toBe(
			'fen is not the source game at sourcePly',
		);
	});
});
