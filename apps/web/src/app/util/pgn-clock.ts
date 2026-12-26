import { parseTimeControl, plyClocks } from '@chesspecker/api-definitions';
import type { GameContent, TimeControl } from '@chesspecker/api-definitions';
import { ChessFen } from '@chesspecker/chess';
import type {
	ChessEvent,
	ChessMoveRecord,
	PgnGame,
	PgnHeaders,
	PgnMoveTime,
	PieceColor,
} from '@chesspecker/chess';

import { hasClock } from '@app/util/has-clock';

const TENTH_MS = 100;

const TOLERANCE_MS = 1_000;

export type TimedGame = Pick<GameContent, 'startFen' | 'record' | 'timeControl' | 'elapsedMs'>;

export type GameTimes = Pick<GameContent, 'timeControl' | 'elapsedMs'>;

export abstract class PgnClock {
	static headersOf(timeControl: string | undefined): PgnHeaders {
		if (undefined === timeControl) {
			return {};
		}

		const [standard = '', delay] = timeControl.split('~');

		return { TimeControl: standard, ...(undefined === delay ? {} : { TimeDelay: delay }) };
	}

	static controlOf(headers: PgnHeaders): string | undefined {
		const standard = (headers['TimeControl'] ?? '').trim().replace(/\+0$/, '');
		const delay = (headers['TimeDelay'] ?? '').trim();

		return standard.includes('~')
			? undefined
			: [`${standard}~${delay}`, standard].find((value) => undefined !== parseTimeControl(value));
	}

	static write(game: TimedGame, moves: readonly ChessMoveRecord[]): PgnMoveTime[] {
		const { startFen, record, timeControl = '', elapsedMs = [] } = game;
		const isClocked = hasClock(timeControl);
		const clocks = plyClocks({
			timeControl,
			startTurn: ChessFen.parse(startFen).turn,
			record: record.slice(0, elapsedMs.length),
			elapsedMs: elapsedMs.map((ms) => Math.round(ms / TENTH_MS) * TENTH_MS),
		});

		return moves.map(({ color }, index) => {
			const clock = clocks[index + 1];
			const tookMs = clock?.tookMs[color];

			if (undefined === clock || undefined === tookMs) {
				return {};
			}

			return { ...(isClocked ? { clockMs: clock.left[color] } : {}), tookMs };
		});
	}

	static read(game: PgnGame, record: readonly ChessEvent[]): GameTimes {
		const timeControl = this.controlOf(game.headers);
		const elapsedMs = elapsedOf(game, parseTimeControl(timeControl ?? ''));

		if (undefined === elapsedMs) {
			return {};
		}

		return undefined !== timeControl && clocksFit(game, { timeControl, record, elapsedMs })
			? { timeControl, elapsedMs }
			: { elapsedMs };
	}
}

function elapsedOf(
	{ moves, times = [] }: PgnGame,
	control: TimeControl | undefined,
): number[] | undefined {
	const initialMs = 'clock' === control?.kind ? control.initialMs : undefined;
	const left: Record<PieceColor, number | undefined> = { white: initialMs, black: initialMs };
	const elapsedMs: number[] = [];
	let nowMs = 0;

	for (const [index, { color }] of moves.entries()) {
		const { clockMs, tookMs = deducedMs(control, left[color], clockMs) } = times[index] ?? {};

		if (undefined === tookMs) {
			return undefined;
		}

		nowMs += tookMs;
		left[color] = clockMs;
		elapsedMs.push(nowMs);
	}

	return 0 < elapsedMs.length && Number.isSafeInteger(nowMs) ? elapsedMs : undefined;
}

function deducedMs(
	control: TimeControl | undefined,
	beforeMs: number | undefined,
	clockMs: number | undefined,
): number | undefined {
	if (undefined === control || undefined === clockMs) {
		return undefined;
	}

	if ('move' === control.kind) {
		return Math.max(0, control.perMoveMs - clockMs);
	}

	if (undefined === beforeMs) {
		return undefined;
	}

	const spentMs = beforeMs + control.incrementMs - clockMs;

	return 0 < spentMs ? spentMs + control.delayMs : 0;
}

function clocksFit(
	{ moves, times = [] }: PgnGame,
	game: Required<Omit<TimedGame, 'startFen'>>,
): boolean {
	if (!hasClock(game.timeControl)) {
		return true;
	}

	const clocks = plyClocks({ ...game, startTurn: moves[0]?.color ?? 'white' });

	return moves.every(({ color }, index) => {
		const leftMs = clocks[index + 1]?.left[color] ?? 0;
		const clockMs = times[index]?.clockMs ?? leftMs;

		return 0 <= leftMs && TOLERANCE_MS >= Math.abs(leftMs - clockMs);
	});
}
