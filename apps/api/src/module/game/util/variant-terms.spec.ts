import { parseTimeControl, variantBonusMs, variantTerms } from '@chesspecker/api-definitions';
import type { TimeControl } from '@chesspecker/api-definitions';

function control(value: string): TimeControl {
	const parsed = parseTimeControl(value);

	if (undefined === parsed) {
		throw new Error(`${value} is not a time control`);
	}

	return parsed;
}

describe('variantTerms', () => {
	it('has no window and no bonus when each move has its own deadline', () => {
		expect(variantTerms(control('1/86400'))).toBeUndefined();
	});

	it.each([
		[3, 2, 4, 10],
		[5, 3, 6, 12],
		[10, 6, 12, 15],
		[15, 9, 18, 20],
		[20, 10, 20, 20],
		[30, 10, 20, 25],
		[45, 10, 20, 30],
		[120, 10, 20, 30],
	])('with %i minutes gives %i s plus up to %i s, in %i s', (minutes, fixed, dynamic, window) => {
		expect(variantTerms(control((minutes * 60).toString()))).toEqual({
			windowMs: window * 1_000,
			fixedBonusMs: fixed * 1_000,
			dynamicBonusMs: dynamic * 1_000,
		});
	});
});

describe('variantBonusMs', () => {
	it('gives nothing when each move has its own deadline', () => {
		expect(variantBonusMs(control('1/86400'), 0)).toBe(0);
	});

	it.each([
		[0, 18_000],
		[5_000, 14_000],
		[15_000, 6_000],
		[90_000, 6_000],
	])('for an answer in %i ms gives %i ms', (tookMs, bonusMs) => {
		expect(variantBonusMs(control('600'), tookMs)).toBe(bonusMs);
	});
});
