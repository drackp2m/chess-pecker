import { plyClocks } from '@chesspecker/api-definitions';
import type { ClockedGame } from '@chesspecker/api-definitions';

const DAY = 86_400_000;

const GAME: ClockedGame = {
	timeControl: '600+2',
	startTurn: 'white',
	record: ['e2e4', 'e7e5', 'g1f3'],
	elapsedMs: [5_000, 11_000, 14_000],
};

describe('plyClocks', () => {
	it('has no clock for a move that was not played', () => {
		expect(plyClocks(GAME)).toHaveLength(4);
	});

	it('tells how long each move took even without a time control', () => {
		expect(plyClocks({ ...GAME, timeControl: '' })[3]?.tookMs).toEqual({
			white: 3_000,
			black: 6_000,
		});
	});

	it('starts with the whole time and nothing spent', () => {
		expect(plyClocks(GAME)[0]).toEqual({
			left: { white: 600_000, black: 600_000 },
			tookMs: { white: undefined, black: undefined },
		});
	});

	it('leaves the clocks as they were right after each move', () => {
		expect(plyClocks(GAME)[1]).toEqual({
			left: { white: 597_000, black: 600_000 },
			tookMs: { white: 5_000, black: undefined },
		});
		expect(plyClocks(GAME)[3]).toEqual({
			left: { white: 596_000, black: 596_000 },
			tookMs: { white: 3_000, black: 6_000 },
		});
	});

	it('tells how long each move took in a game by days', () => {
		const byDays = { ...GAME, timeControl: '1/172800', elapsedMs: [1_000, DAY, DAY + 2_000] };

		expect(plyClocks(byDays)[2]).toEqual({
			left: { white: 2 * DAY, black: 2 * DAY },
			tookMs: { white: 1_000, black: DAY - 1_000 },
		});
	});

	it('follows the move that replaced the undone one, from when it began to be thought', () => {
		const undone: ClockedGame = {
			timeControl: '600',
			startTurn: 'white',
			record: ['e2e4', 'e7e5', -2, 'd2d4'],
			elapsedMs: [5_000, 8_000, 20_000, 24_000],
		};

		expect(plyClocks(undone)[1]).toMatchObject({
			left: { white: 580_000 },
			tookMs: { white: 20_000, black: undefined },
		});
		expect(plyClocks(undone)[2]).toBeUndefined();
	});

	it('does not count for a move the time a refused undo was waiting', () => {
		const refused: ClockedGame = {
			timeControl: '600',
			startTurn: 'white',
			record: ['e2e4', 'e7e5', -2, 2, 'g1f3'],
			elapsedMs: [5_000, 8_000, 10_000, 14_000, 17_000],
		};

		expect(plyClocks(refused)[3]?.tookMs).toEqual({ white: 5_000, black: 3_000 });
	});
});
