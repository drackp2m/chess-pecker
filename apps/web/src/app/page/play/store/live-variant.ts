import {
	gameClockAt,
	parseTimeControl,
	variantClockAt,
	variantLog,
} from '@chesspecker/api-definitions';
import type { ClockedGame, LiveGame } from '@chesspecker/api-definitions';
import { ChessFen, ChessRecord, PieceColor } from '@chesspecker/chess';

import { playNotationOn } from '@app/page/play/store/match-state';

export type VariantStanding = 'sent' | 'received' | 'refused';

export interface VariantNames {
	readonly original: string;
	readonly san: string;
}

export function clockedGameOf(
	game: Pick<LiveGame, 'timeControl' | 'startFen' | 'record' | 'elapsedMs'>,
): ClockedGame {
	const { timeControl, startFen, record, elapsedMs } = game;

	return { timeControl, startTurn: ChessFen.parse(startFen).turn, record, elapsedMs };
}

export function variantStanding(
	{ startFen, record }: Pick<LiveGame, 'startFen' | 'record'>,
	color: PieceColor,
): VariantStanding | undefined {
	const startTurn = ChessFen.parse(startFen).turn;
	const { pending } = variantLog({ startTurn, record });

	if (undefined !== pending) {
		return color === pending.by ? 'sent' : 'received';
	}

	const last = record.at(-1);
	const before = variantLog({ startTurn, record: record.slice(0, -1) });

	return 'number' === typeof last && color === before.pending?.by ? 'refused' : undefined;
}

export function pendingNames({
	startFen,
	record,
	pendingVariant,
}: Pick<LiveGame, 'startFen' | 'record' | 'pendingVariant'>): VariantNames {
	const replay = ChessRecord.replay(startFen, record);

	if ('failure' === replay.kind) {
		return { original: '', san: '' };
	}

	return {
		original: replay.moves[replay.cursor]?.san ?? '',
		san: playNotationOn(replay, pendingVariant)?.moves.at(-1)?.san ?? '',
	};
}

export function variantCostMs(
	game: ClockedGame,
	color: PieceColor,
	back: number,
	nowMs: number,
): number {
	const control = parseTimeControl(game.timeControl);
	const clock = gameClockAt(game, nowMs);
	const restored = variantClockAt(game, back, nowMs);

	if ('clock' !== control?.kind || undefined === clock || undefined === restored) {
		return 0;
	}

	return Math.max(0, clock[color] - restored[color] - control.incrementMs);
}
