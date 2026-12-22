import {
	AFTER_E4,
	AFTER_E4_C5,
	AFTER_E4_E5,
	START_FEN,
	positionNode,
} from '../../sync/test/game.fixture';

import { checkPosition, checkSource } from './position-check.util';

const GAME_UUID = '5a1f0c2e-8d3b-4f6a-9e7c-2b4d6f8a0c1e';

const AFTER_D4 = 'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq d3 0 1';

const OPENING = { startFen: START_FEN, record: ['e2e4', 'e7e5'], moves: ['e2e4', 'e7e5'] };

describe('checkPosition', () => {
	it('takes a position of its own', () => {
		expect(checkPosition(positionNode())).toBeUndefined();
	});

	it('takes a position that names its game and the step it was saved at', () => {
		expect(checkPosition(positionNode({ sourceGameUuid: GAME_UUID, sourceAt: 2 }))).toBeUndefined();
	});

	it('takes a position saved exploring, with the line played from that step', () => {
		const position = positionNode({
			sourceGameUuid: GAME_UUID,
			sourceAt: 1,
			sourceMoves: ['c7c5'],
		});

		expect(checkPosition(position)).toBeUndefined();
	});

	it('refuses a fen that is not a position', () => {
		expect(checkPosition(positionNode({ fen: '8/8/8/8/8/8/8/8 w - - 0 1' }))).toBe(
			'fen is not a valid position',
		);
	});

	it('refuses a game without its step', () => {
		expect(checkPosition(positionNode({ sourceGameUuid: GAME_UUID }))).toBe(
			'sourceGameUuid and sourceAt go together',
		);
	});

	it('refuses a step without its game', () => {
		expect(checkPosition(positionNode({ sourceAt: 2 }))).toBe(
			'sourceGameUuid and sourceAt go together',
		);
	});

	it('refuses an explored line without its game', () => {
		expect(checkPosition(positionNode({ sourceMoves: ['c7c5'] }))).toBe(
			'sourceMoves needs sourceGameUuid',
		);
	});
});

describe('checkSource', () => {
	it('takes the position the game reaches after that many steps', () => {
		expect(checkSource(positionNode({ fen: AFTER_E4, sourceAt: 1 }), OPENING)).toBeUndefined();
	});

	it('takes the starting position at step zero', () => {
		expect(checkSource(positionNode({ fen: START_FEN, sourceAt: 0 }), OPENING)).toBeUndefined();
	});

	it('takes a board of a variation taken back later', () => {
		const game = {
			startFen: START_FEN,
			record: ['d2d4', -1, 'e2e4', 'e7e5'],
			moves: ['e2e4', 'e7e5'],
		};

		expect(checkSource(positionNode({ fen: AFTER_D4, sourceAt: 1 }), game)).toBeUndefined();
		expect(checkSource(positionNode({ fen: START_FEN, sourceAt: 2 }), game)).toBeUndefined();
		expect(checkSource(positionNode({ fen: AFTER_E4_E5, sourceAt: 4 }), game)).toBeUndefined();
	});

	it('stops halfway through a step of several plies', () => {
		const game = { startFen: START_FEN, record: ['e2e4', 'e7e5', -2], moves: ['e2e4', 'e7e5'] };

		expect(checkSource(positionNode({ fen: AFTER_E4, sourceAt: 3 }), game)).toBeUndefined();
	});

	it('reads an imported game along its moves', () => {
		const game = { startFen: START_FEN, record: null, moves: ['e2e4', 'e7e5'] };

		expect(checkSource(positionNode({ fen: AFTER_E4_E5, sourceAt: 2 }), game)).toBeUndefined();
	});

	it('plays the explored line from the board the step leaves', () => {
		const position = positionNode({ fen: AFTER_E4_C5, sourceAt: 1, sourceMoves: ['c7c5'] });

		expect(checkSource(position, OPENING)).toBeUndefined();
	});

	it('refuses a step past the end of the game', () => {
		expect(checkSource(positionNode({ sourceAt: 3 }), OPENING)).toBe(
			'the source game is shorter than sourceAt',
		);
	});

	it('refuses an explored line with a move that cannot be played', () => {
		const position = positionNode({ sourceAt: 1, sourceMoves: ['c7c5', 'c5c4', 'e2e4'] });

		expect(checkSource(position, OPENING)).toBe('sourceMoves illegal-move at 1');
	});

	it('refuses a fen the game does not reach there', () => {
		expect(checkSource(positionNode({ fen: AFTER_E4, sourceAt: 2 }), OPENING)).toBe(
			'fen is not where the source leads',
		);
	});

	it('refuses a fen the explored line does not reach', () => {
		const position = positionNode({ fen: AFTER_E4_E5, sourceAt: 1, sourceMoves: ['c7c5'] });

		expect(checkSource(position, OPENING)).toBe('fen is not where the source leads');
	});
});
