import type { TrainingActivityDay } from '@chesspecker/api-definitions';

import { activityDaySeries } from '@app/util/activity-grid';
import { addLabelDays, zoneDayLabel } from '@app/util/timezone-date';

const FULL_SHARE = 100;

export interface ActivityStats {
	readonly today: number;
	readonly streak: number;
	readonly firstTryShare: number | null;
	readonly durationMs: number;
}

export function activityStats(
	days: readonly TrainingActivityDay[],
	totalDays: number,
	timeZone: string,
	today: Date = new Date(),
): ActivityStats {
	const recent = activityDaySeries(days, totalDays, timeZone, today);
	const done = recent.reduce((total, day) => total + day.done, 0);
	const firstTry = recent.reduce((total, day) => total + day.firstTry, 0);

	return {
		today: recent.at(-1)?.done ?? 0,
		streak: activityStreak(days, zoneDayLabel(today, timeZone)),
		firstTryShare: 0 === done ? null : Math.round((firstTry / done) * FULL_SHARE),
		durationMs: recent.reduce((total, day) => total + day.durationMs, 0),
	};
}

function activityStreak(days: readonly TrainingActivityDay[], end: string): number {
	const active = new Set(days.filter((day) => 0 < day.done).map((day) => day.date));
	let date = active.has(end) ? end : addLabelDays(end, -1);
	let streak = 0;

	while (active.has(date)) {
		streak += 1;
		date = addLabelDays(date, -1);
	}

	return streak;
}
