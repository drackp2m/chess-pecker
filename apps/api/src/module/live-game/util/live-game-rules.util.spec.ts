import { Game } from '../../game/game.entity';
import { User } from '../../user/user.entity';

import { colorOf, dropFlag, playMove, resign } from './live-game-rules.util';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const LONE_BLACK_BISHOP = '4kb2/8/8/8/8/8/8/3QK3 w - - 0 1';

describe('live game rules', () => {
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });

	function liveGame(record: string[] = [], startFen = START_FEN): Game {
		return new Game({
			uuid: 'game-1',
			kind: 'friend',
			owner: ada,
			white: ada,
			black: bob,
			startFen,
			timeControl: '600',
			record,
			elapsedMs: record.map((_, index) => (index + 1) * 1_000),
			status: 'playing',
		});
	}

	describe('colorOf', () => {
		it('knows the side of each player and of nobody else', () => {
			const game = liveGame();

			expect(colorOf(game, 'ada')).toBe('white');
			expect(colorOf(game, 'bob')).toBe('black');
			expect(colorOf(game, 'carol')).toBeUndefined();
		});
	});

	describe('playMove', () => {
		it('refuses a move sent without knowing the last one', () => {
			const game = liveGame(['e2e4', 'e7e5']);

			expect(playMove(game, 'ada', { known: 0, move: 'd2d4' }, 5_000)).toBe('stale');
			expect(game.record).toEqual(['e2e4', 'e7e5']);
		});

		it('refuses a move out of turn', () => {
			expect(playMove(liveGame(), 'bob', { known: 0, move: 'e7e5' }, 5_000)).toBe('not-your-turn');
		});

		it('refuses a move that is not legal', () => {
			const game = liveGame();

			expect(playMove(game, 'ada', { known: 0, move: 'e2e5' }, 5_000)).toBe('illegal-move');
			expect(game.record).toEqual([]);
		});

		it('writes the move down with its moment', () => {
			const game = liveGame(['e2e4']);

			expect(playMove(game, 'bob', { known: 1, move: 'e7e5' }, 5_000)).toBe('changed');
			expect(game).toMatchObject({
				record: ['e2e4', 'e7e5'],
				elapsedMs: [1_000, 5_000],
				status: 'playing',
			});
		});

		it('ends the game with the mate', () => {
			const game = liveGame(['f2f3', 'e7e5', 'g2g4']);

			playMove(game, 'bob', { known: 3, move: 'd8h4' }, 5_000);

			expect(game).toMatchObject({ status: 'over', result: '0-1', termination: 'checkmate' });
		});
	});

	describe('resign', () => {
		it('gives the game to the other one, whoever has the turn', () => {
			const byWhite = liveGame();
			const byBlack = liveGame();

			resign(byWhite, 'ada');
			resign(byBlack, 'bob');

			expect(byWhite).toMatchObject({ status: 'over', result: '0-1', termination: 'resignation' });
			expect(byBlack).toMatchObject({ status: 'over', result: '1-0', termination: 'resignation' });
		});
	});

	describe('dropFlag', () => {
		it('gives the game to the one who still has time', () => {
			const game = liveGame(['e2e4']);

			dropFlag(game, 700_000);

			expect(game).toMatchObject({ status: 'over', result: '1-0', termination: 'timeout' });
		});

		it('is a draw when the other one has nothing left to mate with', () => {
			const game = liveGame([], LONE_BLACK_BISHOP);

			dropFlag(game, 700_000);

			expect(game).toMatchObject({ status: 'over', result: '1/2-1/2', termination: 'timeout' });
		});
	});
});
