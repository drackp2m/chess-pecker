import { oppositeColor } from './game';
import type { GameColor } from './game';
import { gameClockAt, undoClockAt } from './game-clock';
import type { ClockedGame } from './game-clock';
import { allowsUndo, parseTimeControl } from './time-control';
import type { TimeControl } from './time-control';
import { undoTerms } from './undo-terms';

const LEAST_WINDOWS_LEFT = 2;

export interface UndoLimits {
	readonly movesBack: number;
	readonly requests: number;
	readonly pauseMoves: number;
}

export const UNDO_LIMITS: UndoLimits = { movesBack: 1, requests: 3, pauseMoves: 2 };

export type UndoRefusal =
	| 'undo-unavailable'
	| 'undo-pending'
	| 'undo-too-far'
	| 'undo-spent'
	| 'undo-short-of-time'
	| 'too-soon';

export interface UndoQuestion {
	readonly by: GameColor;
	readonly back: number;
	readonly nowMs: number;
}

export interface PendingUndo {
	readonly by: GameColor;
	readonly back: number;
}

export interface UndoLog {
	readonly plies: number;
	readonly pending: PendingUndo | undefined;
	readonly requests: Readonly<Record<GameColor, number>>;
	readonly movesSinceRefusal: Readonly<Record<GameColor, number>>;
}

export function undoLog({ startTurn, record }: Pick<ClockedGame, 'startTurn' | 'record'>): UndoLog {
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

export function undoRefusal(
	game: ClockedGame,
	question: UndoQuestion,
	limits: UndoLimits = UNDO_LIMITS,
): UndoRefusal | undefined {
	const control = parseTimeControl(game.timeControl);
	const log = undoLog(game);
	const { by } = question;

	if (undefined === control || !allowsUndo(control)) {
		return 'undo-unavailable';
	}

	if (undefined !== log.pending) {
		return 'undo-pending';
	}

	if (!isWithinReach(game.startTurn, log.plies, question, limits)) {
		return 'undo-too-far';
	}

	if (limits.requests <= log.requests[by]) {
		return 'undo-spent';
	}

	if (log.movesSinceRefusal[by] < limits.pauseMoves) {
		return 'too-soon';
	}

	return isShortOfTime(game, control, question) ? 'undo-short-of-time' : undefined;
}

function isWithinReach(
	startTurn: GameColor,
	plies: number,
	{ by, back }: UndoQuestion,
	{ movesBack }: UndoLimits,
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
	{ back, nowMs }: UndoQuestion,
): boolean {
	const terms = undoTerms(control);
	const refused = gameClockAt(game, nowMs);
	const accepted = undoClockAt(game, back, nowMs);

	if (undefined === terms || undefined === refused || undefined === accepted) {
		return false;
	}

	const least = Math.min(refused.white, refused.black, accepted.white, accepted.black);

	return least < LEAST_WINDOWS_LEFT * terms.windowMs;
}

function colorAt(startTurn: GameColor, ply: number): GameColor {
	return 0 === ply % 2 ? startTurn : oppositeColor(startTurn);
}
