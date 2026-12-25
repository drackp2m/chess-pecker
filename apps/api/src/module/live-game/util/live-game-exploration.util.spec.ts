import type { ChessEvent } from '@chesspecker/chess';

import { Game, GameExploration } from '../../game/game.entity';
import { User } from '../../user/user.entity';

import { explorationsOf, explore } from './live-game-exploration.util';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const OF_BOB: GameExploration = { color: 'black', at: 1, events: ['c7c5'] };

describe('live game explorations', () => {
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });

	function liveGame(record: ChessEvent[], explorations: GameExploration[] | null = null): Game {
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
			explorations,
			status: 'playing',
		});
	}

	describe('explorationsOf', () => {
		it('finds nothing in a game nobody explored', () => {
			expect(explorationsOf(liveGame([]), 'white')).toEqual([]);
		});

		it('leaves out those of the other player', () => {
			const game = liveGame(['e2e4'], [{ color: 'white', at: 0, events: ['d2d4'] }, OF_BOB]);

			expect(explorationsOf(game, 'black')).toEqual([OF_BOB]);
		});
	});

	describe('explore', () => {
		it('finds no game for somebody who does not play it', () => {
			const game = liveGame([]);
			const exploration = { at: 0, events: [] };

			expect(explore(game, 'carol', { index: 0, exploration })).toBe('not-found');
		});

		it('refuses one that leaves a gap after the last one', () => {
			const game = liveGame(['e2e4'], [OF_BOB]);

			expect(explore(game, 'ada', { index: 1, exploration: { at: 1, events: [] } })).toBe('stale');
			expect(game.explorations).toEqual([OF_BOB]);
		});

		it('refuses one that differs from the one already there', () => {
			const game = liveGame(['e2e4'], [OF_BOB]);
			const exploration = { at: 1, events: ['e7e6'] };

			expect(explore(game, 'bob', { index: 0, exploration })).toBe('stale');
			expect(game.explorations).toEqual([OF_BOB]);
		});

		it('refuses one opened past the record', () => {
			const game = liveGame(['e2e4']);

			expect(explore(game, 'ada', { index: 0, exploration: { at: 2, events: [] } })).toBe(
				'invalid',
			);
			expect(game.explorations).toBeNull();
		});

		it('refuses one with a move that is not legal', () => {
			const game = liveGame(['e2e4']);
			const exploration = { at: 1, events: ['e2e4'] };

			expect(explore(game, 'ada', { index: 0, exploration })).toBe('invalid');
		});

		it('refuses more events than fit among all of one player', () => {
			const events = Array.from({ length: 19_999 }, () => 'c7c5');
			const game = liveGame(['e2e4'], [{ color: 'black', at: 1, events }]);
			const exploration = { at: 1, events: ['c7c5', 'g1f3'] };

			expect(explore(game, 'bob', { index: 1, exploration })).toBe('invalid');
			expect(explore(game, 'ada', { index: 0, exploration })).toBe('noted');
		});

		it('keeps the longest one when an earlier version arrives late', () => {
			const game = liveGame(['e2e4'], [OF_BOB]);

			expect(explore(game, 'bob', { index: 0, exploration: { at: 1, events: [] } })).toBe('noted');
			expect(game.explorations).toEqual([OF_BOB]);
		});

		it('adds one with the color of who explored it, next to those of the other', () => {
			const game = liveGame(['e2e4'], [OF_BOB]);
			const exploration = { at: 1, events: [-1, 'd2d4'] };

			expect(explore(game, 'ada', { index: 0, exploration })).toBe('noted');
			expect(game.explorations).toEqual([OF_BOB, { color: 'white', ...exploration }]);
		});

		it('takes one opened before the last one, by another device', () => {
			const game = liveGame(['e2e4'], [OF_BOB]);

			expect(explore(game, 'bob', { index: 1, exploration: { at: 0, events: ['d2d4'] } })).toBe(
				'noted',
			);
			expect(explorationsOf(game, 'black')).toHaveLength(2);
		});

		it('extends the one already there', () => {
			const game = liveGame(['e2e4'], [OF_BOB]);
			const exploration = { at: 1, events: ['c7c5', 'g1f3'] };

			expect(explore(game, 'bob', { index: 0, exploration })).toBe('noted');
			expect(game.explorations).toEqual([{ color: 'black', ...exploration }]);
		});
	});
});
