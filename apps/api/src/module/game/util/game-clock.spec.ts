import { gameClockAt } from '@chesspecker/api-definitions';
import type { ClockedGame } from '@chesspecker/api-definitions';

function game(timeControl: string, elapsedMs: readonly number[] = []): ClockedGame {
	return { timeControl, startTurn: 'white', record: elapsedMs.map(() => 'e2e4'), elapsedMs };
}

describe('gameClockAt', () => {
	it('has no clock for what is not a time control', () => {
		expect(gameClockAt(game('nonsense'), 0)).toBeUndefined();
	});

	it('runs the clock of whoever has the turn', () => {
		expect(gameClockAt(game('600'), 4_000)).toEqual({
			turn: 'white',
			white: 596_000,
			black: 600_000,
			flagAtMs: 600_000,
		});
		expect(gameClockAt(game('600', [4_000]), 10_000)).toEqual({
			turn: 'black',
			white: 596_000,
			black: 594_000,
			flagAtMs: 604_000,
		});
	});

	it('starts with black when the position says so', () => {
		const clock = gameClockAt({ ...game('600'), startTurn: 'black' }, 4_000);

		expect(clock).toMatchObject({ turn: 'black', white: 600_000, black: 596_000 });
	});

	it('gives the increment back after each move', () => {
		expect(gameClockAt(game('600+2', [5_000, 6_000]), 6_000)).toMatchObject({
			turn: 'white',
			white: 597_000,
			black: 601_000,
			flagAtMs: 603_000,
		});
	});

	it('does not count the delay, and does not save what is left of it', () => {
		expect(gameClockAt(game('600~3', [2_000]), 2_000)).toMatchObject({ white: 600_000 });
		expect(gameClockAt(game('600~3', [13_000]), 13_000)).toMatchObject({ white: 590_000 });
		expect(gameClockAt(game('600~3'), 2_000)).toMatchObject({
			white: 600_000,
			flagAtMs: 603_000,
		});
	});

	it('gives every move its own time when there is a deadline by move', () => {
		const day = 86_400_000;

		expect(gameClockAt(game('1/86400', [1_000, 5_000]), 9_000)).toEqual({
			turn: 'white',
			white: day - 4_000,
			black: day,
			flagAtMs: day + 5_000,
		});
	});

	it('never goes below zero', () => {
		expect(gameClockAt(game('60'), 90_000)).toMatchObject({ white: 0, flagAtMs: 60_000 });
	});
});
