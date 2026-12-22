import type { GameEvent, PushPositionNodeParsed } from '@chesspecker/api-definitions';
import { ChessFen, ChessGameLine, ChessGameRecord } from '@chesspecker/chess';

type PositionShape = Pick<
	PushPositionNodeParsed,
	'fen' | 'sourceGameUuid' | 'sourceAt' | 'sourceMoves'
>;

export interface PositionSource {
	readonly startFen: string;
	readonly record?: readonly GameEvent[] | null | undefined;
	readonly moves: readonly string[];
}

export function checkPosition(position: PositionShape): string | undefined {
	if (!ChessFen.isValid(position.fen)) {
		return 'fen is not a valid position';
	}

	if ((undefined === position.sourceGameUuid) !== (undefined === position.sourceAt)) {
		return 'sourceGameUuid and sourceAt go together';
	}

	return undefined === position.sourceMoves || undefined !== position.sourceGameUuid
		? undefined
		: 'sourceMoves needs sourceGameUuid';
}

export function checkSource(position: PositionShape, game: PositionSource): string | undefined {
	const record = game.record ?? game.moves;
	const at = position.sourceAt ?? 0;

	if (ChessGameRecord.units(record) < at) {
		return 'the source game is shorter than sourceAt';
	}

	const entered = ChessGameRecord.cut(record, at);
	const events = [...entered, ...(position.sourceMoves ?? [])];
	const replay = ChessGameRecord.replay(game.startFen, events);

	if ('failure' === replay.kind) {
		return replay.at < entered.length
			? 'the source game cannot be replayed'
			: `sourceMoves ${replay.reason} at ${(replay.at - entered.length).toString()}`;
	}

	return isShown(replay, position.fen) ? undefined : 'fen is not where the source leads';
}

function isShown(line: ChessGameLine, fen: string): boolean {
	const reached = line.positions[line.cursor];

	return undefined !== reached && ChessFen.serialize(reached) === fen;
}
