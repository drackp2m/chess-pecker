import { describe, expect, it } from 'vitest';

import { StillGame, stillGameOf, stillTime, timingOf } from '@app/page/play/store/seated-player';
import { INITIAL_FEN, gameDetail, gameRow } from '@app/testing/game.harness';

const TIMING = { elapsedMs: [2_000, 5_000], nowMs: 9_000 };

const PLAYED: StillGame = {
	timeControl: '600',
	startFen: INITIAL_FEN,
	record: ['e2e4', 'e7e5'],
	status: 'over',
	...TIMING,
};

describe('timingOf', () => {
	it('takes the end of the last move as the end of the game', () => {
		const game = gameRow({ kind: 'imported', elapsedMs: [2_000, 5_000] });

		expect(timingOf({ kind: 'own', game })).toEqual({ elapsedMs: [2_000, 5_000], nowMs: 5_000 });
	});

	it('leaves no time to whoever lost on time', () => {
		const game = gameDetail({
			kind: 'friend',
			timeControl: '600',
			elapsedMs: [2_000, 5_000],
			status: 'over',
			result: '0-1',
			termination: 'timeout',
		});
		const still = stillGameOf({ kind: 'seen', game }) ?? PLAYED;

		expect(stillTime(still, 'white', 2)).toEqual({ reading: 'still', ms: 0 });
		expect(stillTime(still, 'black', 2)).toEqual({ reading: 'still', ms: 597_000 });
	});
});

describe('stillGameOf', () => {
	it('has no clocks for a game whose times are not known', () => {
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

	it('tells only how long each move took when the clocks are not known', () => {
		expect(stillTime({ ...PLAYED, timeControl: '' }, 'black', 2)).toEqual({
			reading: 'took',
			ms: 3_000,
		});
	});
});
