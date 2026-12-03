import type { GameEvent, PushPositionNodeParsed } from '@chesspecker/api-definitions';
import { ChessFen, ChessGameRecord } from '@chesspecker/chess';

type PositionShape = Pick<PushPositionNodeParsed, 'fen' | 'sourceGameUuid' | 'sourcePly'>;

export interface PositionSource {
	readonly startFen: string;
	readonly record?: readonly GameEvent[] | null | undefined;
	readonly moves: readonly string[];
}

export function checkPosition(position: PositionShape): string | undefined {
	if (!ChessFen.isValid(position.fen)) {
		return 'fen is not a valid position';
	}

	return (undefined === position.sourceGameUuid) === (undefined === position.sourcePly)
		? undefined
		: 'sourceGameUuid and sourcePly go together';
}

export function checkSource(position: PositionShape, game: PositionSource): string | undefined {
	const replay = ChessGameRecord.replay(game.startFen, game.record ?? game.moves);

	if ('failure' === replay.kind) {
		return 'the source game cannot be replayed';
	}

	const reached = replay.positions[position.sourcePly ?? 0];

	if (undefined === reached) {
		return 'the source game is shorter than sourcePly';
	}

	return ChessFen.serialize(reached) === position.fen
		? undefined
		: 'fen is not the source game at sourcePly';
}
