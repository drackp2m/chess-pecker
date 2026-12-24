import type { ChessEvent } from '@chesspecker/chess';

import { Game } from '../../game/game.entity';
import { User } from '../../user/user.entity';

import { answerVariant, lapseVariant, requestVariant } from './live-game-variant.util';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const DAY = 86_400_000;

describe('live game variants', () => {
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });

	function liveGame(record: ChessEvent[], over: Partial<Game> = {}): Game {
		return new Game({
			uuid: 'game-1',
			kind: 'friend',
			owner: ada,
			white: ada,
			black: bob,
			startFen: START_FEN,
			timeControl: '600',
			record,
			elapsedMs: record.map((_, index) => (index + 1) * 1_000),
			status: 'playing',
			...over,
		});
	}

	function waitingGame(over: Partial<Game> = {}): Game {
		return liveGame(['e2e4', 'e7e5', -2], { pendingVariant: 'd2d4', ...over });
	}

	describe('requestVariant', () => {
		it('refuses whoever does not play the game', () => {
			const request = { known: 2, back: 2, move: 'd2d4' };

			expect(requestVariant(liveGame(['e2e4', 'e7e5']), 'carol', request, 5_000)).toBe('not-found');
		});

		it('refuses a request that crossed with a move, without spending it', () => {
			const game = liveGame(['e2e4', 'e7e5']);

			expect(requestVariant(game, 'ada', { known: 1, back: 1, move: 'd2d4' }, 5_000)).toBe('stale');
			expect(game.record).toEqual(['e2e4', 'e7e5']);
		});

		it('refuses what the limits do not allow', () => {
			const game = liveGame(['e2e4', 'e7e5']);

			expect(requestVariant(game, 'ada', { known: 2, back: 1, move: 'd7d5' }, 5_000)).toBe(
				'variant-too-far',
			);
		});

		it.each(['e2e5', 'e2e4'])('refuses %s, illegal or the same move again', (move) => {
			const game = liveGame(['e2e4', 'e7e5']);

			expect(requestVariant(game, 'ada', { known: 2, back: 2, move }, 5_000)).toBe('illegal-move');
			expect(game.record).toEqual(['e2e4', 'e7e5']);
		});

		it('writes the way back down and keeps the variant apart', () => {
			const game = liveGame(['e2e4', 'e7e5']);

			expect(requestVariant(game, 'ada', { known: 2, back: 2, move: 'd2d4' }, 5_000)).toBe(
				'changed',
			);
			expect(game).toMatchObject({
				record: ['e2e4', 'e7e5', -2],
				elapsedMs: [1_000, 2_000, 5_000],
				pendingVariant: 'd2d4',
				status: 'playing',
			});
		});
	});

	describe('answerVariant', () => {
		it('refuses an answer sent without knowing the request', () => {
			expect(answerVariant(waitingGame(), 'bob', { known: 2, isAccepted: true }, 5_000)).toBe(
				'stale',
			);
		});

		it('refuses when there is nothing to answer, or it is the own one', () => {
			const answer = { known: 3, isAccepted: true };
			const game = waitingGame();

			expect(answerVariant(liveGame(['e2e4', 'e7e5', 'g1f3']), 'bob', answer, 5_000)).toBe(
				'no-variant',
			);
			expect(answerVariant(game, 'ada', answer, 5_000)).toBe('no-variant');
			expect(game.pendingVariant).toBe('d2d4');
		});

		it('goes back to the line when it is refused', () => {
			const game = waitingGame();

			expect(answerVariant(game, 'bob', { known: 3, isAccepted: false }, 5_000)).toBe('changed');
			expect(game).toMatchObject({
				record: ['e2e4', 'e7e5', -2, 2],
				elapsedMs: [1_000, 2_000, 3_000, 5_000],
				pendingVariant: null,
			});
		});

		it('plays the variant when it is accepted', () => {
			const game = waitingGame();

			expect(answerVariant(game, 'bob', { known: 3, isAccepted: true }, 5_000)).toBe('changed');
			expect(game).toMatchObject({
				record: ['e2e4', 'e7e5', -2, 'd2d4'],
				elapsedMs: [1_000, 2_000, 3_000, 5_000],
				pendingVariant: null,
				status: 'playing',
			});
		});

		it('declines the draw of the rival with the accepted variant', () => {
			const game = waitingGame({ drawOffer: { by: 'black', at: 2, status: 'pending' } });

			answerVariant(game, 'bob', { known: 3, isAccepted: true }, 5_000);

			expect(game.drawOffer).toMatchObject({ by: 'black', status: 'declined' });
		});

		it('ends the game when the variant is mate', () => {
			const game = liveGame(['f2f3', 'e7e5', 'g2g4', 'h7h6', -1], { pendingVariant: 'd8h4' });

			answerVariant(game, 'ada', { known: 5, isAccepted: true }, 6_000);

			expect(game).toMatchObject({
				record: ['f2f3', 'e7e5', 'g2g4', 'h7h6', -1, 'd8h4'],
				status: 'over',
				result: '0-1',
				termination: 'checkmate',
			});
		});
	});

	describe('lapseVariant', () => {
		it('leaves alone a game with nothing to answer', () => {
			const game = liveGame(['e2e4', 'e7e5']);

			expect(lapseVariant(game, 90_000)).toBe(false);
			expect(game.record).toEqual(['e2e4', 'e7e5']);
		});

		it('waits for the whole window', () => {
			expect(lapseVariant(waitingGame(), 17_999)).toBe(false);
		});

		it('refuses it at the end of the window, however late it is noticed', () => {
			const game = waitingGame();

			expect(lapseVariant(game, 90_000)).toBe(true);
			expect(game).toMatchObject({
				record: ['e2e4', 'e7e5', -2, 2],
				elapsedMs: [1_000, 2_000, 3_000, 18_000],
				pendingVariant: null,
				status: 'playing',
			});
		});

		it('waits for a whole deadline when each move has its own', () => {
			const game = waitingGame({ timeControl: '1/86400' });

			expect(lapseVariant(game, DAY + 2_999)).toBe(false);
			expect(lapseVariant(game, DAY + 3_000)).toBe(true);
			expect(game.elapsedMs?.at(-1)).toBe(DAY + 3_000);
		});

		it('leaves the end to the flag when the rival still had to move', () => {
			const game = liveGame(['e2e4', -1], { timeControl: '1/86400', pendingVariant: 'd2d4' });

			expect(lapseVariant(game, 2 * DAY)).toBe(false);
		});
	});
});
