import { gameClockAt, parseTimeControl, undoClockAt, undoLog } from '@chesspecker/api-definitions';
import type { ClockedGame, LiveGame } from '@chesspecker/api-definitions';
import { ChessFen, ChessRecord, PieceColor } from '@chesspecker/chess';

import { playNotationOn } from '@app/page/play/store/match-state';

export type UndoStanding = 'sent' | 'received' | 'refused';

export interface UndoNames {
	readonly original: string;
	readonly san: string;
}

export function clockedGameOf(
	game: Pick<LiveGame, 'timeControl' | 'startFen' | 'record' | 'elapsedMs'>,
): ClockedGame {
	const { timeControl, startFen, record, elapsedMs } = game;

	return { timeControl, startTurn: ChessFen.parse(startFen).turn, record, elapsedMs };
}

export function undoStanding(
	{ startFen, record }: Pick<LiveGame, 'startFen' | 'record'>,
	color: PieceColor,
): UndoStanding | undefined {
	const startTurn = ChessFen.parse(startFen).turn;
	const { pending } = undoLog({ startTurn, record });

	if (undefined !== pending) {
		return color === pending.by ? 'sent' : 'received';
	}

	const last = record.at(-1);
	const before = undoLog({ startTurn, record: record.slice(0, -1) });

	return 'number' === typeof last && color === before.pending?.by ? 'refused' : undefined;
}

export function pendingNames({
	startFen,
	record,
	pendingUndo,
}: Pick<LiveGame, 'startFen' | 'record' | 'pendingUndo'>): UndoNames {
	const replay = ChessRecord.replay(startFen, record);

	if ('failure' === replay.kind) {
		return { original: '', san: '' };
	}

	return {
		original: replay.moves[replay.cursor]?.san ?? '',
		san: playNotationOn(replay, pendingUndo)?.moves.at(-1)?.san ?? '',
	};
}

export function undoCostMs(
	game: ClockedGame,
	color: PieceColor,
	back: number,
	nowMs: number,
): number {
	const control = parseTimeControl(game.timeControl);
	const clock = gameClockAt(game, nowMs);
	const restored = undoClockAt(game, back, nowMs);

	if ('clock' !== control?.kind || undefined === clock || undefined === restored) {
		return 0;
	}

	return Math.max(0, clock[color] - restored[color] - control.incrementMs);
}
