import type { GameColor } from './game';
import { parseTimeControl } from './time-control';
import type { TimeControl } from './time-control';

export interface ClockedGame {
	readonly timeControl: string;
	readonly startTurn: GameColor;
	readonly elapsedMs: readonly number[];
}

export interface GameClock {
	readonly turn: GameColor;
	readonly white: number;
	readonly black: number;
	readonly flagAtMs: number;
}

export function gameClockAt(game: ClockedGame, nowMs: number): GameClock | undefined {
	const control = parseTimeControl(game.timeControl);

	if (undefined === control) {
		return undefined;
	}

	const budget = 'clock' === control.kind ? control.initialMs : control.perMoveMs;
	const left: Record<GameColor, number> = { white: budget, black: budget };
	let turn = game.startTurn;
	let since = 0;

	for (const at of game.elapsedMs) {
		left[turn] = leftAfterMove(control, left[turn], at - since);
		since = at;
		turn = 'white' === turn ? 'black' : 'white';
	}

	const flagAtMs = since + left[turn] + delayOf(control);

	left[turn] = Math.max(0, leftAfter(control, left[turn], nowMs - since));

	return { turn, white: left.white, black: left.black, flagAtMs };
}

function leftAfterMove(control: TimeControl, left: number, spentMs: number): number {
	return 'clock' === control.kind
		? leftAfter(control, left, spentMs) + control.incrementMs
		: control.perMoveMs;
}

function leftAfter(control: TimeControl, left: number, spentMs: number): number {
	return left - Math.max(0, spentMs - delayOf(control));
}

function delayOf(control: TimeControl): number {
	return 'clock' === control.kind ? control.delayMs : 0;
}
