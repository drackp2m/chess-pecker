import { UNDO_LIMITS, undoLog, undoRefusal } from '@chesspecker/api-definitions';
import type { ClockedGame, UndoLimits } from '@chesspecker/api-definitions';

const FOUR_PLIES = ['e2e4', 'e7e5', 'g1f3', 'b8c6'];

const TWO_BACK: UndoLimits = { ...UNDO_LIMITS, movesBack: 2 };

function game(record: readonly (string | number)[], over: Partial<ClockedGame> = {}): ClockedGame {
	return {
		timeControl: '600',
		startTurn: 'white',
		record,
		elapsedMs: record.map((_, index) => (index + 1) * 1_000),
		...over,
	};
}

describe('undoLog', () => {
	it('knows who waits for an answer, also when black starts', () => {
		expect(undoLog(game(['e2e4', 'e7e5', -2])).pending).toEqual({ by: 'white', back: 2 });
		expect(undoLog(game(['e7e5', -1], { startTurn: 'black' })).pending).toEqual({
			by: 'black',
			back: 1,
		});
	});

	it('counts the requests of each one and follows the line', () => {
		const log = undoLog(game(['e2e4', -1, 'd2d4', 'd7d5', 'c2c4', -2, 2, 'e7e6']));

		expect(log).toMatchObject({
			plies: 4,
			pending: undefined,
			requests: { white: 1, black: 1 },
			movesSinceRefusal: { white: Infinity, black: 1 },
		});
	});
});

describe('undoRefusal', () => {
	it.each(['60', '120', 'nonsense'])('allows no undo with %s', (timeControl) => {
		const question = { by: 'white', back: 2, nowMs: 5_000 } as const;

		expect(undoRefusal(game(FOUR_PLIES, { timeControl }), question)).toBe('undo-unavailable');
	});

	it('waits for the answer to the one before, whoever asked', () => {
		const pending = game([...FOUR_PLIES, -2]);

		expect(undoRefusal(pending, { by: 'white', back: 2, nowMs: 6_000 })).toBe('undo-pending');
		expect(undoRefusal(pending, { by: 'black', back: 1, nowMs: 6_000 })).toBe('undo-pending');
	});

	it.each([
		['white', 0, 'undo-too-far', 'undo-too-far'],
		['white', 1, 'undo-too-far', 'undo-too-far'],
		['white', 2, undefined, undefined],
		['white', 4, 'undo-too-far', undefined],
		['white', 6, 'undo-too-far', 'undo-too-far'],
		['black', 1, undefined, undefined],
		['black', 3, 'undo-too-far', undefined],
		['black', 5, 'undo-too-far', 'undo-too-far'],
	] as const)('%s going back %i says %s with one move and %s with two', (by, back, one, two) => {
		const question = { by, back, nowMs: 5_000 };

		expect(undoRefusal(game(FOUR_PLIES), question)).toBe(one);
		expect(undoRefusal(game(FOUR_PLIES), question, TWO_BACK)).toBe(two);
	});

	it('runs out of requests for each one apart', () => {
		const spent = game(['e2e4', -1, 'd2d4', -1, 'c2c4', -1, 'g1f3', 'd7d5']);

		expect(undoRefusal(spent, { by: 'white', back: 2, nowMs: 9_000 })).toBe('undo-spent');
		expect(undoRefusal(spent, { by: 'black', back: 1, nowMs: 9_000 })).toBeUndefined();
	});

	it('waits for two own moves after a refusal', () => {
		const once = ['e2e4', -1, 1, 'e7e5', 'g1f3', 'b8c6'];

		expect(undoRefusal(game(once), { by: 'white', back: 2, nowMs: 7_000 })).toBe('too-soon');
		expect(
			undoRefusal(game([...once, 'f1c4']), { by: 'white', back: 1, nowMs: 8_000 }),
		).toBeUndefined();
	});

	it('looks at the clock of whoever asks with the undo already charged', () => {
		const late = game(['e2e4', 'e7e5'], { elapsedMs: [500_000, 565_000] });

		expect(undoRefusal(late, { by: 'white', back: 2, nowMs: 570_001 })).toBe('undo-short-of-time');
		expect(undoRefusal(late, { by: 'white', back: 2, nowMs: 570_000 })).toBeUndefined();
	});

	it('looks at the clock of the rival too', () => {
		const late = game(['e2e4', 'e7e5', 'g1f3'], { elapsedMs: [1_000, 551_000, 552_000] });

		expect(undoRefusal(late, { by: 'white', back: 1, nowMs: 572_001 })).toBe('undo-short-of-time');
		expect(undoRefusal(late, { by: 'white', back: 1, nowMs: 572_000 })).toBeUndefined();
	});

	it('is never short of time when each move has its own deadline', () => {
		const days = game(['e2e4'], { timeControl: '1/86400' });

		expect(undoRefusal(days, { by: 'white', back: 1, nowMs: 86_400_000 })).toBeUndefined();
	});
});
