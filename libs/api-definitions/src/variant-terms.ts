import type { TimeControl } from './time-control';

const MAX_BONUS_SHARE = 0.03;
const LEAST_MAX_BONUS_MS = 6_000;
const MOST_MAX_BONUS_MS = 30_000;
const FIXED_BONUS_SHARE = 1 / 3;

const SHORTEST_WINDOW_MS = 10_000;

const WINDOWS: readonly VariantWindow[] = [
	{ fromMs: 2_700_000, windowMs: 30_000 },
	{ fromMs: 1_800_000, windowMs: 25_000 },
	{ fromMs: 900_000, windowMs: 20_000 },
	{ fromMs: 600_000, windowMs: 15_000 },
	{ fromMs: 300_000, windowMs: 12_000 },
];

interface VariantWindow {
	readonly fromMs: number;
	readonly windowMs: number;
}

export interface VariantTerms {
	readonly windowMs: number;
	readonly fixedBonusMs: number;
	readonly dynamicBonusMs: number;
}

export function variantTerms(control: TimeControl): VariantTerms | undefined {
	if ('move' === control.kind) {
		return undefined;
	}

	const { initialMs } = control;
	const share = Math.round(initialMs * MAX_BONUS_SHARE);
	const maxBonusMs = Math.min(Math.max(share, LEAST_MAX_BONUS_MS), MOST_MAX_BONUS_MS);
	const fixedBonusMs = Math.round(maxBonusMs * FIXED_BONUS_SHARE);

	return {
		windowMs: WINDOWS.find(({ fromMs }) => fromMs <= initialMs)?.windowMs ?? SHORTEST_WINDOW_MS,
		fixedBonusMs,
		dynamicBonusMs: maxBonusMs - fixedBonusMs,
	};
}

export function variantBonusMs(control: TimeControl, tookMs: number): number {
	const terms = variantTerms(control);

	if (undefined === terms) {
		return 0;
	}

	const { windowMs, fixedBonusMs, dynamicBonusMs } = terms;
	const unused = 1 - Math.min(Math.max(tookMs / windowMs, 0), 1);

	return fixedBonusMs + Math.round(dynamicBonusMs * unused);
}
