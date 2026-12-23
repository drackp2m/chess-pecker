import { z } from 'zod';

const MINUTE = 60;
const DAY = 86_400;
const SECOND_MS = 1_000;

const ABANDON_SHARE = 0.1;
const MIN_ABANDON_MARGIN_MS = 30_000;
const MAX_ABANDON_MARGIN_MS = 300_000;
const MIN_VARIANT_CLOCK_MS = 180_000;

const SECONDS = '[1-9][0-9]{0,6}';

export const TIME_CONTROL_PATTERN = `^(${SECONDS}|(0|${SECONDS})[+~]${SECONDS}|1/${SECONDS})$`;

const TIME_CONTROL = new RegExp(TIME_CONTROL_PATTERN);

export const timeControlSchema = z.string().regex(TIME_CONTROL);

export interface ClockTimeControl {
	readonly kind: 'clock';
	readonly initialMs: number;
	readonly incrementMs: number;
	readonly delayMs: number;
}

export interface MoveTimeControl {
	readonly kind: 'move';
	readonly perMoveMs: number;
}

export type TimeControl = ClockTimeControl | MoveTimeControl;

export interface ClockTier {
	readonly minutes: readonly number[];
	readonly bonusSeconds: readonly number[];
}

export const CLOCK_TIERS: readonly ClockTier[] = [
	{ minutes: [1, 2, 3], bonusSeconds: [1, 2, 3] },
	{ minutes: [5, 10], bonusSeconds: [2, 3, 5] },
	{ minutes: [15, 20, 30], bonusSeconds: [5, 10, 15] },
	{ minutes: [45, 60, 120], bonusSeconds: [10, 15, 30] },
];

export const MOVE_DAYS: readonly number[] = [1, 2, 3];

export const OFFERED_TIME_CONTROLS: readonly string[] = [
	...CLOCK_TIERS.flatMap(tierTimeControls),
	...MOVE_DAYS.map((days) => `1/${(days * DAY).toString()}`),
];

export function parseTimeControl(value: string): TimeControl | undefined {
	if (!TIME_CONTROL.test(value)) {
		return undefined;
	}

	if (value.startsWith('1/')) {
		return { kind: 'move', perMoveMs: toMs(value.slice(2)) };
	}

	const [initial, increment] = value.split('+');
	const [clock, delay] = (initial ?? '').split('~');

	return {
		kind: 'clock',
		initialMs: toMs(clock),
		incrementMs: toMs(increment),
		delayMs: toMs(delay),
	};
}

export function timeControlLabel(value: string): string | undefined {
	const control = parseTimeControl(value);

	if (undefined === control) {
		return undefined;
	}

	if ('move' === control.kind) {
		const seconds = control.perMoveMs / SECOND_MS;

		return 0 === seconds % DAY ? `${(seconds / DAY).toString()}d` : `1/${clockLabel(seconds)}`;
	}

	return `${clockLabel(control.initialMs / SECOND_MS)}${bonusLabel(control)}`;
}

export function abandonMarginMs(control: TimeControl): number | undefined {
	if ('move' === control.kind) {
		return undefined;
	}

	const share = Math.round(control.initialMs * ABANDON_SHARE);

	return Math.min(Math.max(share, MIN_ABANDON_MARGIN_MS), MAX_ABANDON_MARGIN_MS);
}

export function allowsVariants(control: TimeControl): boolean {
	return 'move' === control.kind || MIN_VARIANT_CLOCK_MS <= control.initialMs;
}

function tierTimeControls(tier: ClockTier): string[] {
	return tier.minutes.flatMap((minutes) => {
		const initial = (minutes * MINUTE).toString();

		return [
			initial,
			...tier.bonusSeconds.map((seconds) => `${initial}+${seconds.toString()}`),
			...tier.bonusSeconds.map((seconds) => `${initial}~${seconds.toString()}`),
		];
	});
}

function toMs(seconds: string | undefined): number {
	return Number(seconds ?? 0) * SECOND_MS;
}

function clockLabel(seconds: number): string {
	const minutes = Math.floor(seconds / MINUTE).toString();
	const rest = seconds % MINUTE;

	return 0 === rest ? minutes : `${minutes}:${rest.toString().padStart(2, '0')}`;
}

function bonusLabel(control: ClockTimeControl): string {
	if (0 < control.incrementMs) {
		return `+${(control.incrementMs / SECOND_MS).toString()}`;
	}

	return 0 < control.delayMs ? `~${(control.delayMs / SECOND_MS).toString()}` : '';
}
