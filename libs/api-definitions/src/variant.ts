import { oppositeColor } from './game';
import type { GameColor } from './game';
import { gameClockAt, variantClockAt } from './game-clock';
import type { ClockedGame } from './game-clock';
import { allowsVariants, parseTimeControl } from './time-control';
import type { TimeControl } from './time-control';
import { variantTerms } from './variant-terms';

const LEAST_WINDOWS_LEFT = 2;

export interface VariantLimits {
	readonly movesBack: number;
	readonly requests: number;
	readonly pauseMoves: number;
}

export const VARIANT_LIMITS: VariantLimits = { movesBack: 1, requests: 3, pauseMoves: 2 };

export type VariantRefusal =
	| 'variant-unavailable'
	| 'variant-pending'
	| 'variant-too-far'
	| 'variant-spent'
	| 'variant-short-of-time'
	| 'too-soon';

export interface VariantQuestion {
	readonly by: GameColor;
	readonly back: number;
	readonly nowMs: number;
}

export interface PendingVariant {
	readonly by: GameColor;
	readonly back: number;
}

export interface VariantLog {
	readonly plies: number;
	readonly pending: PendingVariant | undefined;
	readonly requests: Readonly<Record<GameColor, number>>;
	readonly movesSinceRefusal: Readonly<Record<GameColor, number>>;
}

export function variantLog({
	startTurn,
	record,
}: Pick<ClockedGame, 'startTurn' | 'record'>): VariantLog {
	const requests = { white: 0, black: 0 };
	const movesSinceRefusal = { white: Infinity, black: Infinity };
	let plies = 0;
	let back = 0;

	for (const event of record) {
		if ('string' === typeof event) {
			movesSinceRefusal[colorAt(startTurn, plies - back)] += 1;
			plies += 1 - back;
			back = 0;
		} else if (0 > event) {
			back = -event;
			requests[colorAt(startTurn, plies - back)] += 1;
		} else {
			movesSinceRefusal[colorAt(startTurn, plies - back)] = 0;
			back = 0;
		}
	}

	const pending = 0 === back ? undefined : { by: colorAt(startTurn, plies - back), back };

	return { plies, pending, requests, movesSinceRefusal };
}

export function variantRefusal(
	game: ClockedGame,
	question: VariantQuestion,
	limits: VariantLimits = VARIANT_LIMITS,
): VariantRefusal | undefined {
	const control = parseTimeControl(game.timeControl);
	const log = variantLog(game);
	const { by } = question;

	if (undefined === control || !allowsVariants(control)) {
		return 'variant-unavailable';
	}

	if (undefined !== log.pending) {
		return 'variant-pending';
	}

	if (!isWithinReach(game.startTurn, log.plies, question, limits)) {
		return 'variant-too-far';
	}

	if (limits.requests <= log.requests[by]) {
		return 'variant-spent';
	}

	if (log.movesSinceRefusal[by] < limits.pauseMoves) {
		return 'too-soon';
	}

	return isShortOfTime(game, control, question) ? 'variant-short-of-time' : undefined;
}

function isWithinReach(
	startTurn: GameColor,
	plies: number,
	{ by, back }: VariantQuestion,
	{ movesBack }: VariantLimits,
): boolean {
	return (
		Number.isInteger(back) &&
		0 < back &&
		back <= Math.min(plies, 2 * movesBack) &&
		by === colorAt(startTurn, plies - back)
	);
}

function isShortOfTime(
	game: ClockedGame,
	control: TimeControl,
	{ back, nowMs }: VariantQuestion,
): boolean {
	const terms = variantTerms(control);
	const refused = gameClockAt(game, nowMs);
	const accepted = variantClockAt(game, back, nowMs);

	if (undefined === terms || undefined === refused || undefined === accepted) {
		return false;
	}

	const least = Math.min(refused.white, refused.black, accepted.white, accepted.black);

	return least < LEAST_WINDOWS_LEFT * terms.windowMs;
}

function colorAt(startTurn: GameColor, ply: number): GameColor {
	return 0 === ply % 2 ? startTurn : oppositeColor(startTurn);
}
