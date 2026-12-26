import { FOOLS_MATE, gameNode, importedNode } from '../../sync/test/game.fixture';

import { checkGame } from './game-check.util';

const STALEMATE_FEN = '7k/4Q3/6K1/8/8/8/8/8 w - - 0 1';

describe('checkGame', () => {
	describe('its fields', () => {
		it('refuses a step in the record of an imported game', () => {
			expect(checkGame(importedNode({ record: ['e2e4', 'e7e5', -1] }))).toBe(
				'an imported game has no steps',
			);
		});

		it('asks a game played here for the colour of its owner', () => {
			expect(checkGame(gameNode({ playerColor: null }))).toBe('playerColor is required');
		});

		it('refuses a colour on an imported game', () => {
			expect(checkGame(importedNode({ playerColor: 'white' }))).toBe(
				'an imported game has no playerColor',
			);
		});

		it('refuses an import key on a game played here', () => {
			expect(checkGame(gameNode({ importKey: 'key' }))).toBe(
				'only an imported game has an importKey',
			);
		});
	});

	describe('its times', () => {
		it('refuses them on a game played here', () => {
			expect(checkGame(gameNode({ elapsedMs: [] }))).toBe('only an imported game brings its times');
		});

		it('asks for one for each event', () => {
			expect(checkGame(importedNode({ elapsedMs: [1_000] }))).toBe(
				'elapsedMs has one time for each event of the record',
			);
		});

		it('refuses a move played before the one before it', () => {
			expect(checkGame(importedNode({ elapsedMs: [2_000, 1_000, 3_000] }))).toBe(
				'elapsedMs goes back in time',
			);
		});

		it('takes those of an imported game', () => {
			expect(checkGame(importedNode({ elapsedMs: [0, 1_000, 1_000] }))).toBeUndefined();
		});
	});

	describe('its outcome', () => {
		it('refuses a result on a game being played', () => {
			expect(checkGame(gameNode({ result: '1-0' }))).toBe('a game being played has no result');
		});

		it('asks a finished game for its result', () => {
			expect(checkGame(gameNode({ status: 'over', termination: 'resignation' }))).toBe(
				'a finished game has a result',
			);
		});

		it('asks a finished game played here for its termination', () => {
			expect(checkGame(gameNode({ status: 'over', result: '1-0' }))).toBe(
				'a finished game has a termination',
			);
		});

		it('lets an imported game finish without saying how', () => {
			expect(checkGame(importedNode({ termination: null }))).toBeUndefined();
		});
	});

	describe('its replay', () => {
		it('refuses a record that does not replay, saying where', () => {
			expect(checkGame(gameNode({ record: ['e2e4', 'e2e4'] }))).toBe('illegal-move at 1');
		});

		it('refuses a starting position that is not a legal one', () => {
			expect(checkGame(gameNode({ startFen: '8/8/8/8/8/8/8/8 w - - 0 1' }))).toBe(
				'invalid-fen at -1',
			);
		});

		it('replays an imported game too', () => {
			expect(checkGame(importedNode({ record: ['e2e4', 'e2e4'] }))).toBe('illegal-move at 1');
		});
	});

	describe('its explorations', () => {
		const STEPPED_BACK = { record: ['e2e4', 'e7e5', -2] };

		it('refuses them on an imported game', () => {
			expect(checkGame(importedNode({ explorations: [] }))).toBe(
				'only a game played here has explorations',
			);
		});

		it('refuses one that opens past the record', () => {
			expect(checkGame(gameNode({ explorations: [{ at: 3, events: [] }] }))).toBe(
				'exploration 0 opens past the record',
			);
		});

		it('refuses one that opens before the one before it', () => {
			const explorations = [
				{ at: 2, events: [] },
				{ at: 1, events: [] },
			];

			expect(checkGame(gameNode({ explorations }))).toBe(
				'exploration 1 opens before the one before it',
			);
		});

		it('refuses one that does not replay from where it opened, saying where', () => {
			expect(
				checkGame(gameNode({ ...STEPPED_BACK, explorations: [{ at: 3, events: ['d2d4'] }] })),
			).toBe('exploration 0 illegal-move at 0');
		});

		it('refuses a step that leaves the line', () => {
			expect(checkGame(gameNode({ explorations: [{ at: 2, events: ['g1f3', -1, 2] }] }))).toBe(
				'exploration 0 invalid-step at 2',
			);
		});

		it('takes the ones that replay from where they opened, halfway through a step', () => {
			const explorations = [
				{ at: 3, events: ['c7c5'] },
				{ at: 4, events: ['d2d4', -1, 'c2c4'] },
			];

			expect(checkGame(gameNode({ ...STEPPED_BACK, explorations }))).toBeUndefined();
		});
	});

	describe('its ending', () => {
		it('refuses a finish by the rules the position does not reach', () => {
			expect(
				checkGame(gameNode({ status: 'over', result: '1/2-1/2', termination: 'stalemate' })),
			).toBe('the game has not ended by the rules');
		});

		it('refuses a draw by agreement that is not a draw', () => {
			expect(checkGame(gameNode({ status: 'over', result: '1-0', termination: 'agreement' }))).toBe(
				'the game has not ended by the rules',
			);
		});

		it('refuses a resignation that is a draw', () => {
			expect(
				checkGame(gameNode({ status: 'over', result: '1/2-1/2', termination: 'resignation' })),
			).toBe('the game has not ended by the rules');
		});

		it('refuses a game still being played that the rules already finished', () => {
			expect(checkGame(gameNode({ record: FOOLS_MATE }))).toBe(
				'the rules end the game by checkmate',
			);
		});

		it('refuses the wrong winner of a checkmate', () => {
			expect(
				checkGame(
					gameNode({
						record: FOOLS_MATE,
						status: 'over',
						result: '1-0',
						termination: 'checkmate',
					}),
				),
			).toBe('the rules end the game by checkmate');
		});

		it('takes a checkmate with its winner', () => {
			expect(
				checkGame(
					gameNode({
						record: FOOLS_MATE,
						status: 'over',
						result: '0-1',
						termination: 'checkmate',
					}),
				),
			).toBeUndefined();
		});

		it('takes a stalemate as a draw', () => {
			expect(
				checkGame(
					gameNode({
						startFen: STALEMATE_FEN,
						record: ['e7f7'],
						status: 'over',
						result: '1/2-1/2',
						termination: 'stalemate',
					}),
				),
			).toBeUndefined();
		});

		it('takes a resignation in a position that goes on', () => {
			expect(
				checkGame(gameNode({ status: 'over', result: '0-1', termination: 'resignation' })),
			).toBeUndefined();
		});

		it('takes a game being played', () => {
			expect(checkGame(gameNode())).toBeUndefined();
		});
	});
});
