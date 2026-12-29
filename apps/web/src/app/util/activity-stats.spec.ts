import type { TrainingActivityDay } from '@chesspecker/api-definitions';
import { describe, expect, it } from 'vitest';

import { emptyActivityDay } from '@app/util/activity-day';
import { activityStats } from '@app/util/activity-stats';

const TODAY = new Date('2026-12-20T12:00:00.000Z');

function day(date: string, done: number, firstTry = 0, durationMs = 0): TrainingActivityDay {
	return { ...emptyActivityDay(date), done, firstTry, durationMs };
}

describe('activityStats', () => {
	it('has no share to give when nothing was done', () => {
		expect(activityStats([], 14, 'UTC', TODAY)).toEqual({
			today: 0,
			streak: 0,
			firstTryShare: null,
			durationMs: 0,
		});
	});

	it('leaves out of the totals what falls before the range', () => {
		const days = [
			day('2026-12-01', 50, 50, 9000),
			day('2026-12-19', 6, 3, 2000),
			day('2026-12-20', 4, 3, 1000),
		];

		expect(activityStats(days, 14, 'UTC', TODAY)).toEqual({
			today: 4,
			streak: 2,
			firstTryShare: 60,
			durationMs: 3000,
		});
	});

	it('keeps the streak alive while today is still empty', () => {
		const days = [day('2026-12-18', 1), day('2026-12-19', 1)];

		expect(activityStats(days, 14, 'UTC', TODAY).streak).toBe(2);
	});

	it('breaks the streak on the first empty day', () => {
		const days = [day('2026-12-17', 1), day('2026-12-19', 1), day('2026-12-20', 1)];

		expect(activityStats(days, 14, 'UTC', TODAY).streak).toBe(2);
	});
});
