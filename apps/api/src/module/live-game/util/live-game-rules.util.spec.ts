import type { ChessEvent } from '@chesspecker/chess';

import { Game } from '../../game/game.entity';
import { User } from '../../user/user.entity';

import {
	answerDraw,
	claimVictory,
	colorOf,
	dropFlag,
	offerDraw,
	playMove,
	resign,
} from './live-game-rules.util';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const LONE_BLACK_BISHOP = '4kb2/8/8/8/8/8/8/3QK3 w - - 0 1';

describe('live game rules', () => {
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });

	function liveGame(record: ChessEvent[] = [], startFen = START_FEN): Game {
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

		it('refuses a move while a variant waits for its answer', () => {
			const game = liveGame(['e2e4', -1]);

			expect(playMove(game, 'bob', { known: 2, move: 'e7e5' }, 5_000)).toBe('variant-pending');
			expect(game.record).toEqual(['e2e4', -1]);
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

		it('declines the draw that the other one offered, and keeps its own', () => {
			const offered = liveGame(['e2e4']);
			const answered = liveGame(['e2e4']);

			offerDraw(offered, 'bob', 5_000);
			playMove(offered, 'bob', { known: 1, move: 'e7e5' }, 5_000);
			offerDraw(answered, 'ada', 5_000);
			playMove(answered, 'bob', { known: 1, move: 'e7e5' }, 5_000);

			expect(offered.drawOffer).toEqual({ by: 'black', at: 1, status: 'pending' });
			expect(answered.drawOffer).toEqual({ by: 'white', at: 1, status: 'declined' });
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

			resign(byWhite, 'ada', 5_000);
			resign(byBlack, 'bob', 5_000);

			expect(byWhite).toMatchObject({ status: 'over', result: '0-1', termination: 'resignation' });
			expect(byBlack).toMatchObject({ status: 'over', result: '1-0', termination: 'resignation' });
		});

		it('refuses the variant that was waiting, so that the line ends where it was', () => {
			const game = liveGame(['e2e4', -1]);

			game.pendingVariant = 'd2d4';
			resign(game, 'bob', 5_000);

			expect(game).toMatchObject({
				record: ['e2e4', -1, 1],
				elapsedMs: [1_000, 2_000, 5_000],
				pendingVariant: null,
				result: '1-0',
			});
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

	describe('dropFlag with a variant waiting', () => {
		it('refuses it at the moment the time ran out', () => {
			const game = liveGame(['e2e4', -1]);

			game.timeControl = '1/86400';
			dropFlag(game, 99_000_000);

			expect(game).toMatchObject({
				record: ['e2e4', -1, 1],
				elapsedMs: [1_000, 2_000, 86_401_000],
				result: '1-0',
				termination: 'timeout',
			});
		});
	});

	describe('claimVictory', () => {
		it.each([null, 60_001])('refuses while the claim is for %s', (claimAtMs) => {
			const game = liveGame(['e2e4']);

			expect(claimVictory(game, 'ada', { nowMs: 60_000, claimAtMs })).toBe('not-claimable');
			expect(game.status).toBe('playing');
		});

		it('gives the game to whoever stayed', () => {
			const game = liveGame(['e2e4']);

			expect(claimVictory(game, 'ada', { nowMs: 60_000, claimAtMs: 60_000 })).toBe('changed');
			expect(game).toMatchObject({ status: 'over', result: '1-0', termination: 'abandonment' });
		});

		it('gives the game to whoever stayed even with nothing left to mate with', () => {
			const game = liveGame([], LONE_BLACK_BISHOP);

			claimVictory(game, 'bob', { nowMs: 60_000, claimAtMs: 60_000 });

			expect(game).toMatchObject({ result: '0-1', termination: 'abandonment' });
		});
	});

	describe('offerDraw', () => {
		it('refuses a second offer until some moves have gone by', () => {
			const game = liveGame(['e2e4', 'e7e5']);

			offerDraw(game, 'ada', 5_000);

			expect(offerDraw(game, 'ada', 5_000)).toBe('too-soon');

			answerDraw(game, 'bob', false, 5_000);

			expect(offerDraw(game, 'ada', 5_000)).toBe('too-soon');

			game.record = [...game.record, 'g1f3', 'b8c6', 'f1c4', 'f8c5'];

			expect(offerDraw(game, 'ada', 5_000)).toBe('changed');
		});

		it('leaves the offer waiting for the other one', () => {
			const game = liveGame(['e2e4']);

			expect(offerDraw(game, 'ada', 5_000)).toBe('changed');
			expect(game).toMatchObject({
				status: 'playing',
				drawOffer: { by: 'white', at: 1, status: 'pending' },
			});
		});

		it('agrees the draw when both offer it', () => {
			const game = liveGame(['e2e4']);

			offerDraw(game, 'ada', 5_000);
			offerDraw(game, 'bob', 5_000);

			expect(game).toMatchObject({
				status: 'over',
				result: '1/2-1/2',
				termination: 'agreement',
				drawOffer: null,
			});
		});
	});

	describe('answerDraw', () => {
		it('refuses when there is no offer to answer', () => {
			const game = liveGame(['e2e4']);

			expect(answerDraw(game, 'bob', true, 5_000)).toBe('no-offer');

			offerDraw(game, 'ada', 5_000);

			expect(answerDraw(game, 'ada', true, 5_000)).toBe('no-offer');
			expect(game.status).toBe('playing');
		});

		it('keeps playing when it is declined', () => {
			const game = liveGame(['e2e4']);

			offerDraw(game, 'ada', 5_000);

			expect(answerDraw(game, 'bob', false, 5_000)).toBe('changed');
			expect(game).toMatchObject({ status: 'playing', drawOffer: { status: 'declined' } });
		});

		it('ends the game when it is accepted', () => {
			const game = liveGame(['e2e4']);

			offerDraw(game, 'ada', 5_000);
			answerDraw(game, 'bob', true, 5_000);

			expect(game).toMatchObject({ result: '1/2-1/2', termination: 'agreement' });
		});
	});
});
