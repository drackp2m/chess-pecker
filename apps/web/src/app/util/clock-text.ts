const SECOND_MS = 1_000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export const LOW_TIME_MS = 20 * SECOND_MS;

export interface DaysLeft {
	readonly days: string;
	readonly hours: string;
}

export type LastingUnit = 'day' | 'hour' | 'minute' | 'second';

export interface LastingPart {
	readonly unit: LastingUnit;
	readonly value: number;
}

export abstract class ClockText {
	static days(leftMs: number): DaysLeft | undefined {
		return DAY_MS > leftMs
			? undefined
			: {
					days: String(Math.floor(leftMs / DAY_MS)),
					hours: String(Math.floor((leftMs % DAY_MS) / HOUR_MS)),
				};
	}

	static time(leftMs: number): string {
		const left = Math.max(0, leftMs);
		const hours = Math.floor(left / HOUR_MS);
		const minutes = Math.floor((left % HOUR_MS) / MINUTE_MS);
		const seconds = twoDigits(Math.floor((left % MINUTE_MS) / SECOND_MS));

		if (0 < hours) {
			return `${String(hours)}:${twoDigits(minutes)}:${seconds}`;
		}

		const tenths = LOW_TIME_MS > left ? `.${String(Math.floor((left % SECOND_MS) / 100))}` : '';

		return `${String(minutes)}:${seconds}${tenths}`;
	}

	static lasting(ms: number): readonly LastingPart[] {
		const days = Math.floor(ms / DAY_MS);
		const hours = Math.floor((ms % DAY_MS) / HOUR_MS);
		const minutes = Math.floor((ms % HOUR_MS) / MINUTE_MS);

		if (0 < days) {
			return withRest({ unit: 'day', value: days }, { unit: 'hour', value: hours });
		}

		if (0 < hours) {
			return withRest({ unit: 'hour', value: hours }, { unit: 'minute', value: minutes });
		}

		return 0 < minutes
			? [{ unit: 'minute', value: minutes }]
			: [{ unit: 'second', value: Math.floor(ms / SECOND_MS) }];
	}

	static countdown(leftMs: number): string {
		return minutesAndSeconds(Math.ceil(Math.max(0, leftMs) / SECOND_MS));
	}

	static elapsed(ms: number): string {
		return minutesAndSeconds(Math.floor(Math.max(0, ms) / SECOND_MS));
	}
}

function withRest(part: LastingPart, rest: LastingPart): readonly LastingPart[] {
	return 0 === rest.value ? [part] : [part, rest];
}

function minutesAndSeconds(seconds: number): string {
	return `${String(Math.floor(seconds / 60))}:${twoDigits(seconds % 60)}`;
}

function twoDigits(value: number): string {
	return String(value).padStart(2, '0');
}
