import {
	ChessEvent,
	ChessExploration,
	ChessMove,
	ChessRecord,
	ChessReplay,
} from '@chesspecker/chess';

export interface RecordedPlay {
	readonly from: number;
	readonly stood: number;
	readonly back: number | undefined;
}

export type EventWrite = (events: readonly ChessEvent[]) => ChessEvent[];

export function playRecord(
	record: readonly ChessEvent[],
	move: ChessMove,
	play: RecordedPlay,
): ChessEvent[] {
	const played = ChessRecord.append(record, play.from - play.stood, move);

	return undefined === play.back ? played : ChessRecord.walk(played, play.back - play.from - 1);
}

export function isNextEvent(known: readonly ChessEvent[], record: readonly ChessEvent[]): boolean {
	return known.length + 1 === record.length && isStartOf(known, record);
}

export function isSameRecord(known: readonly ChessEvent[], record: readonly ChessEvent[]): boolean {
	return known.length === record.length && isStartOf(known, record);
}

export function isAwaitingAnswer(record: readonly ChessEvent[]): boolean {
	const last = record.at(-1);

	return 'number' === typeof last && 0 > last;
}

export function openExploration(
	record: readonly ChessEvent[],
	explorations: readonly ChessExploration[],
	{ moves, cursor }: ChessReplay,
): ChessExploration[] {
	const events = ChessRecord.walk([], cursor - standOf(record, moves.length));

	return [...explorations, { at: ChessRecord.endAt(record), events }];
}

export function exploreFurther(
	explorations: readonly ChessExploration[],
	write: EventWrite,
): ChessExploration[] {
	const open = explorations.at(-1);

	if (undefined === open) {
		return [...explorations];
	}

	return [...explorations.slice(0, -1), { ...open, events: write(open.events) }];
}

function standOf(record: readonly ChessEvent[], plies: number): number {
	const lastMove = record.findLastIndex((event) => 'string' === typeof event);

	return record.slice(lastMove + 1).reduce<number>((ply, step) => ply + Number(step), plies);
}

function isStartOf(known: readonly ChessEvent[], record: readonly ChessEvent[]): boolean {
	return known.every((event, index) => event === record[index]);
}
