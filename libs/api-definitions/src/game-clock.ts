import type { ChessEvent } from '@chesspecker/chess';

import { oppositeColor } from './game';
import type { GameColor } from './game';
import { parseTimeControl } from './time-control';
import type { TimeControl } from './time-control';
import { undoBonusMs, undoTerms } from './undo-terms';

const UNTIMED: TimeControl = { kind: 'move', perMoveMs: 0 };

export interface ClockedGame {
	readonly timeControl: string;
	readonly startTurn: GameColor;
	readonly record: readonly ChessEvent[];
	readonly elapsedMs: readonly number[];
}

export type ClockPair = Readonly<Record<GameColor, number>>;

export interface GameClock extends ClockPair {
	readonly turn: GameColor;
	readonly flagAtMs: number;
	readonly answerByMs: number | undefined;
}

export interface PlyClock {
	readonly left: ClockPair;
	readonly tookMs: Readonly<Record<GameColor, number | undefined>>;
}

interface ClockTurn {
	readonly color: GameColor;
	readonly left: ClockPair;
	readonly since: number;
	readonly spentMs: number;
	readonly tookMs: number | undefined;
}

interface ClockRequest {
	readonly by: GameColor;
	readonly back: number;
	readonly at: number;
}

interface ClockDraft {
	readonly control: TimeControl;
	readonly turns: ClockTurn[];
	request: ClockRequest | undefined;
}

export function gameClockAt(game: ClockedGame, nowMs: number): GameClock | undefined {
	const draft = replayClock(game);

	if (undefined === draft) {
		return undefined;
	}

	const { control } = draft;
	const turn = runningTurn(draft);
	const { color, left, since, spentMs } = turn;

	return {
		...left,
		[color]: Math.max(0, leftOn(control, turn, nowMs)),
		turn: color,
		flagAtMs: since - spentMs + left[color] + delayOf(control),
		answerByMs: answerBy(draft),
	};
}

export function plyClocks(game: ClockedGame): readonly PlyClock[] {
	const { turns } = replayWith(parseTimeControl(game.timeControl) ?? UNTIMED, game);

	return turns.map(({ color, left, tookMs }, ply) => {
		const beforeMs = turns[ply - 1]?.tookMs;

		return {
			left,
			tookMs:
				'black' === color ? { white: tookMs, black: beforeMs } : { white: beforeMs, black: tookMs },
		};
	});
}

export function undoClockAt(game: ClockedGame, back: number, nowMs: number): ClockPair | undefined {
	const draft = replayClock(game);

	return undefined === draft ? undefined : restoredLeft(draft, back, nowMs);
}

function replayClock(game: ClockedGame): ClockDraft | undefined {
	const control = parseTimeControl(game.timeControl);

	return undefined === control ? undefined : replayWith(control, game);
}

function replayWith(control: TimeControl, game: ClockedGame): ClockDraft {
	const budget = 'clock' === control.kind ? control.initialMs : control.perMoveMs;
	const left = { white: budget, black: budget };
	const draft: ClockDraft = {
		control,
		turns: [{ color: game.startTurn, left, since: 0, spentMs: 0, tookMs: undefined }],
		request: undefined,
	};

	for (const [index, event] of game.record.entries()) {
		write(draft, event, game.elapsedMs[index] ?? turnBack(draft, 0).since);
	}

	return draft;
}

function write(draft: ClockDraft, event: ChessEvent, at: number): void {
	const { request, turns } = draft;

	if ('number' === typeof event && 0 > event) {
		draft.request = { by: turnBack(draft, -event).color, back: -event, at };

		return;
	}

	draft.request = undefined;

	if ('string' === typeof event) {
		const next = undefined === request ? afterMove(draft, at) : afterAcceptance(draft, request, at);

		turns.length -= request?.back ?? 0;
		turns.push(next);
	} else if (undefined !== request) {
		turns.splice(-1, 1, afterRefusal(draft, request, at));
	}
}

function afterMove(draft: ClockDraft, at: number): ClockTurn {
	const { control } = draft;
	const turn = turnBack(draft, 0);
	const left = withIncrement(control, leftOn(control, turn, at));

	return {
		color: oppositeColor(turn.color),
		left: { ...turn.left, [turn.color]: left },
		since: at,
		spentMs: 0,
		tookMs: spentAt(turn, at),
	};
}

function afterAcceptance(draft: ClockDraft, request: ClockRequest, at: number): ClockTurn {
	const { control } = draft;
	const { by, back } = request;
	const rival = oppositeColor(by);
	const left = restoredLeft(draft, back, request.at);

	return {
		color: rival,
		left: {
			...left,
			[by]: withIncrement(control, left[by]),
			[rival]: afterDecision(control, left[rival], at - request.at),
		},
		since: at,
		spentMs: 0,
		tookMs: spentAt(turnBack(draft, back), request.at),
	};
}

function afterRefusal(draft: ClockDraft, request: ClockRequest, at: number): ClockTurn {
	const { control } = draft;
	const turn = turnBack(draft, 0);
	const rival = oppositeColor(request.by);
	const tookMs = at - request.at;

	if (rival === turn.color) {
		const left = turn.left[rival] + undoBonusMs(control, tookMs);

		return { ...turn, left: { ...turn.left, [rival]: left } };
	}

	return {
		...turn,
		left: { ...turn.left, [rival]: afterDecision(control, turn.left[rival], tookMs) },
		since: at,
		spentMs: turn.spentMs + request.at - turn.since,
	};
}

function runningTurn(draft: ClockDraft): ClockTurn {
	const { control, request } = draft;
	const turn = turnBack(draft, 0);

	if (undefined === request) {
		return turn;
	}

	const rival = oppositeColor(request.by);
	const fixedBonusMs = undoTerms(control)?.fixedBonusMs ?? 0;
	const left = { ...turn.left, [rival]: turn.left[rival] + fixedBonusMs };

	if (rival === turn.color) {
		return { ...turn, left };
	}

	return {
		color: rival,
		left: { ...left, [request.by]: leftOn(control, turn, request.at) },
		since: request.at,
		spentMs: delayOf(control),
		tookMs: undefined,
	};
}

function answerBy({ control, request, turns }: ClockDraft): number | undefined {
	if (undefined === request) {
		return undefined;
	}

	if ('move' === control.kind) {
		return request.by === turns.at(-1)?.color ? request.at + control.perMoveMs : undefined;
	}

	return request.at + (undoTerms(control)?.windowMs ?? 0);
}

function restoredLeft(draft: ClockDraft, back: number, askedAt: number): ClockPair {
	const original = turnBack(draft, back);

	return {
		...turnBack(draft, back - 1).left,
		[original.color]: leftOn(draft.control, original, askedAt),
	};
}

function turnBack({ turns }: ClockDraft, back: number): ClockTurn {
	const turn = turns.at(-1 - back);

	if (undefined === turn) {
		throw new Error(`There is no turn ${back.toString()} plies back`);
	}

	return turn;
}

function spentAt({ spentMs, since }: ClockTurn, nowMs: number): number {
	return spentMs + nowMs - since;
}

function leftOn(control: TimeControl, turn: ClockTurn, nowMs: number): number {
	return turn.left[turn.color] - Math.max(0, spentAt(turn, nowMs) - delayOf(control));
}

function withIncrement(control: TimeControl, left: number): number {
	return 'clock' === control.kind ? left + control.incrementMs : control.perMoveMs;
}

function afterDecision(control: TimeControl, left: number, tookMs: number): number {
	return 'clock' === control.kind
		? left - tookMs + undoBonusMs(control, tookMs)
		: control.perMoveMs;
}

function delayOf(control: TimeControl): number {
	return 'clock' === control.kind ? control.delayMs : 0;
}
