import {
	OFFERED_TIME_CONTROLS,
	abandonMarginMs,
	allowsVariants,
	parseTimeControl,
	timeControlLabel,
	timeControlSchema,
} from '@chesspecker/api-definitions';
import type { TimeControl } from '@chesspecker/api-definitions';

function clock(minutes: number): TimeControl {
	return { kind: 'clock', initialMs: minutes * 60_000, incrementMs: 0, delayMs: 0 };
}

const TWO_DAYS: TimeControl = { kind: 'move', perMoveMs: 172_800_000 };

describe('parseTimeControl', () => {
	it.each(['', '0', '-600', '600+0', '600~0', '600~3+2', '600+2~3', '40/7200', '1/0', '10 min'])(
		'refuses %j',
		(value) => {
			expect(parseTimeControl(value)).toBeUndefined();
			expect(timeControlSchema.safeParse(value).success).toBe(false);
		},
	);

	it('reads a clock with nothing added', () => {
		expect(parseTimeControl('600')).toStrictEqual(clock(10));
	});

	it('reads an increment', () => {
		expect(parseTimeControl('600+2')).toStrictEqual({ ...clock(10), incrementMs: 2_000 });
	});

	it('reads a delay', () => {
		expect(parseTimeControl('600~3')).toStrictEqual({ ...clock(10), delayMs: 3_000 });
	});

	it('reads a clock that only lives on its increment', () => {
		expect(parseTimeControl('0+1')).toStrictEqual({ ...clock(0), incrementMs: 1_000 });
	});

	it('reads a deadline per move', () => {
		expect(parseTimeControl('1/172800')).toStrictEqual(TWO_DAYS);
	});
});

describe('timeControlLabel', () => {
	it('has nothing to say about what it cannot read', () => {
		expect(timeControlLabel('600~3+2')).toBeUndefined();
	});

	it.each([
		['600', '10'],
		['600+2', '10+2'],
		['600~3', '10~3'],
		['7200+30', '120+30'],
		['100', '1:40'],
		['30+1', '0:30+1'],
		['1/172800', '2d'],
		['1/5400', '1/90'],
	])('writes %s as %s', (value, label) => {
		expect(timeControlLabel(value)).toBe(label);
	});
});

describe('abandonMarginMs', () => {
	it('has no margin with a deadline per move', () => {
		expect(abandonMarginMs(TWO_DAYS)).toBeUndefined();
	});

	it.each([
		[1, 30_000],
		[5, 30_000],
		[10, 60_000],
		[30, 180_000],
		[60, 300_000],
		[120, 300_000],
	])('gives a clock of %i minutes %i ms', (minutes, margin) => {
		expect(abandonMarginMs(clock(minutes))).toBe(margin);
	});
});

describe('allowsVariants', () => {
	it.each([1, 2])('refuses them on a clock of %i minutes', (minutes) => {
		expect(allowsVariants(clock(minutes))).toBe(false);
	});

	it('allows them from three minutes on', () => {
		expect(allowsVariants(clock(3))).toBe(true);
	});

	it('allows them with a deadline per move', () => {
		expect(allowsVariants(TWO_DAYS)).toBe(true);
	});
});

describe('OFFERED_TIME_CONTROLS', () => {
	it('only offers what it can read, once each', () => {
		const unreadable = OFFERED_TIME_CONTROLS.filter(
			(value) => undefined === parseTimeControl(value),
		);

		expect(unreadable).toEqual([]);
		expect(new Set(OFFERED_TIME_CONTROLS).size).toBe(OFFERED_TIME_CONTROLS.length);
	});

	it('offers each clock alone, with increments and with delays', () => {
		expect(OFFERED_TIME_CONTROLS.filter((value) => /^600(?!\d)/.test(value))).toEqual([
			'600',
			'600+2',
			'600+3',
			'600+5',
			'600~2',
			'600~3',
			'600~5',
		]);
	});

	it('offers one, two and three days per move', () => {
		expect(OFFERED_TIME_CONTROLS.filter((value) => value.startsWith('1/'))).toEqual([
			'1/86400',
			'1/172800',
			'1/259200',
		]);
	});
});
