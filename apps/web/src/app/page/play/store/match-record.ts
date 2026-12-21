import type { GameEvent, GameExploration } from '@chesspecker/api-definitions';
import { ChessGameRecord, ChessMove } from '@chesspecker/chess';

export interface RecordedPlay {
	readonly from: number;
	readonly stood: number;
	readonly back: number | undefined;
}

export type EventWrite = (events: readonly GameEvent[]) => GameEvent[];

export function playRecord(
	record: readonly GameEvent[],
	move: ChessMove,
	play: RecordedPlay,
): GameEvent[] {
	const played = ChessGameRecord.append(record, play.from - play.stood, move);

	return undefined === play.back ? played : ChessGameRecord.walk(played, play.back - play.from - 1);
}

export function openExploration(
	record: readonly GameEvent[],
	explorations: readonly GameExploration[],
): GameExploration[] {
	return [...explorations, { at: ChessGameRecord.units(record), events: [] }];
}

export function exploreFurther(
	explorations: readonly GameExploration[],
	write: EventWrite,
): GameExploration[] {
	const open = explorations.at(-1);

	if (undefined === open) {
		return [...explorations];
	}

	return [...explorations.slice(0, -1), { ...open, events: write(open.events) }];
}
