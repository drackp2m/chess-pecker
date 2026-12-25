import { describe, expect, it } from 'vitest';

import { INITIAL_FEN, liveGame } from '@app/testing/game.harness';
import { isTurnOf, mostUrgentFirst, turnOf } from '@app/util/live-game-turn';

describe('turnOf', () => {
	it('alternates from whoever starts', () => {
		const startFen = INITIAL_FEN.replace(' w ', ' b ');

		expect(turnOf(liveGame())).toBe('white');
		expect(turnOf(liveGame({ record: ['e2e4'] }))).toBe('black');
		expect(turnOf(liveGame({ startFen }))).toBe('black');
	});

	it('is of whoever has to answer while an undo waits', () => {
		expect(turnOf(liveGame({ record: ['e2e4', 'e7e5', -2] }))).toBe('black');
		expect(turnOf(liveGame({ record: ['e2e4', 'e7e5', -1] }))).toBe('white');
	});
});

describe('isTurnOf', () => {
	it('is the turn of only one of the two', () => {
		expect(isTurnOf(liveGame(), 'uuid-ada')).toBe(true);
		expect(isTurnOf(liveGame(), 'uuid-bob')).toBe(false);
	});
});

describe('mostUrgentFirst', () => {
	it('puts the clock first, then the games that wait for you, and keeps the rest in order', () => {
		const timeControl = '1/172800';
		const theirs = liveGame({ uuid: 'theirs', timeControl, record: ['e2e4'] });
		const alsoTheirs = { ...theirs, uuid: 'also-theirs' };
		const mine = liveGame({ uuid: 'mine', timeControl });
		const clock = liveGame({ uuid: 'clock', record: ['e2e4'] });

		expect(mostUrgentFirst([theirs, alsoTheirs, mine, clock], 'uuid-ada')).toEqual([
			clock,
			mine,
			theirs,
			alsoTheirs,
		]);
	});
});
