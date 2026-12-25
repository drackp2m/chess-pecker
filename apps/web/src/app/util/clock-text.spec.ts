import { describe, expect, it } from 'vitest';

import { ClockText } from '@app/util/clock-text';

const HOUR = 3_600_000;

const DAY = 24 * HOUR;

describe('ClockText', () => {
	it('never shows less than nothing', () => {
		expect(ClockText.time(-500)).toBe('0:00.0');
	});

	it('adds the tenths once there is little time left', () => {
		expect(ClockText.time(19_950)).toBe('0:19.9');
		expect(ClockText.time(20_000)).toBe('0:20');
	});

	it('writes minutes and seconds, and hours when there are any', () => {
		expect(ClockText.time(600_000)).toBe('10:00');
		expect(ClockText.time(65_400)).toBe('1:05');
		expect(ClockText.time(HOUR + 125_000)).toBe('1:02:05');
	});

	it('counts days only from one on', () => {
		expect(ClockText.days(DAY - 1)).toBeUndefined();
		expect(ClockText.days(DAY + 5 * HOUR + 1)).toEqual({ days: '1', hours: '5' });
	});

	it.each([
		[45_900, [{ unit: 'second', value: 45 }]],
		[12 * 60_000 + 30_000, [{ unit: 'minute', value: 12 }]],
		[
			3 * HOUR + 20 * 60_000,
			[
				{ unit: 'hour', value: 3 },
				{ unit: 'minute', value: 20 },
			],
		],
		[
			DAY + 3 * HOUR + 60_000,
			[
				{ unit: 'day', value: 1 },
				{ unit: 'hour', value: 3 },
			],
		],
		[2 * DAY, [{ unit: 'day', value: 2 }]],
	])('tells how long %i ms last with two units at most', (ms, parts) => {
		expect(ClockText.lasting(ms)).toEqual(parts);
	});

	it.each([
		[60_000, '1:00'],
		[59_001, '1:00'],
		[1, '0:01'],
		[-5, '0:00'],
	])('counts %i ms down in whole seconds as %s', (leftMs, text) => {
		expect(ClockText.countdown(leftMs)).toBe(text);
	});

	it('counts up only the seconds that have gone by', () => {
		expect(ClockText.elapsed(3_999)).toBe('0:03');
		expect(ClockText.elapsed(125_000)).toBe('2:05');
	});
});
