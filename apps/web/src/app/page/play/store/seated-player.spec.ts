import { describe, expect, it } from 'vitest';

import { StillGame, stillGameOf, stillTime } from '@app/page/play/store/seated-player';
import { INITIAL_FEN, gameDetail, gameRow } from '@app/testing/game.harness';

const TIMING = { elapsedMs: [2_000, 5_000], nowMs: 9_000 };

const PLAYED: StillGame = {
	timeControl: '600',
	startFen: INITIAL_FEN,
	record: ['e2e4', 'e7e5'],
	status: 'over',
	...TIMING,
};

describe('stillGameOf', () => {
	it('has no clocks for a game of the device nor for one whose times are not known', () => {
		expect(stillGameOf({ kind: 'own', game: gameRow() })).toBeUndefined();
		expect(stillGameOf({ kind: 'seen', game: gameDetail() })).toBeUndefined();
	});

	it('takes the times of the copy', () => {
		const game = gameDetail({ kind: 'friend', timeControl: '600', status: 'over' });

		expect(stillGameOf({ kind: 'seen', game, timing: TIMING })).toEqual(PLAYED);
	});
});

describe('stillTime', () => {
	it('does not know the time of a move that was not played', () => {
		expect(stillTime(PLAYED, 'white', 5)).toEqual({ reading: 'still', ms: undefined });
	});

	it('shows the clocks as they were left by the move on the board', () => {
		expect(stillTime(PLAYED, 'white', 1)).toEqual({ reading: 'still', ms: 598_000 });
		expect(stillTime(PLAYED, 'black', 1)).toEqual({ reading: 'still', ms: 600_000 });
	});

	it('ends a finished game with the time there was at the end', () => {
		expect(stillTime(PLAYED, 'white', 2)).toEqual({ reading: 'still', ms: 594_000 });
		expect(stillTime({ ...PLAYED, status: 'playing' }, 'white', 2)).toEqual({
			reading: 'still',
			ms: 598_000,
		});
	});

	it('tells in a game by days how long the last move of each took', () => {
		const byDays = { ...PLAYED, timeControl: '1/172800' };

		expect(stillTime(byDays, 'black', 2)).toEqual({ reading: 'took', ms: 3_000 });
		expect(stillTime(byDays, 'black', 1)).toEqual({ reading: 'took', ms: undefined });
	});
});
