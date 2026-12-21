import type { GameEvent } from '@chesspecker/api-definitions';
import { ChessGameRecord, ChessMove } from '@chesspecker/chess';

export interface RecordedPlay {
	readonly from: number;
	readonly stood: number;
	readonly back: number | undefined;
}

export function playRecord(
	record: readonly GameEvent[],
	move: ChessMove,
	play: RecordedPlay,
): GameEvent[] {
	const played = ChessGameRecord.append(record, play.from - play.stood, move);

	return undefined === play.back ? played : ChessGameRecord.walk(played, play.back - play.from - 1);
}
