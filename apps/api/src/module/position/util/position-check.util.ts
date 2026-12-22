import type { PushPositionNodeParsed } from '@chesspecker/api-definitions';
import { ChessEvent, ChessFen, ChessRecord, ChessReplay } from '@chesspecker/chess';

type PositionShape = Pick<
	PushPositionNodeParsed,
	'fen' | 'sourceGameUuid' | 'sourceAt' | 'sourceMoves'
>;

export interface PositionSource {
	readonly startFen: string;
	readonly record: readonly ChessEvent[];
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
	const at = position.sourceAt ?? 0;

	if (ChessRecord.endAt(game.record) < at) {
		return 'the source game is shorter than sourceAt';
	}

	const entered = ChessRecord.cut(game.record, at);
	const events = [...entered, ...(position.sourceMoves ?? [])];
	const replay = ChessRecord.replay(game.startFen, events);

	if ('failure' === replay.kind) {
		return replay.index < entered.length
			? 'the source game cannot be replayed'
			: `sourceMoves ${replay.reason} at ${(replay.index - entered.length).toString()}`;
	}

	return isShown(replay, position.fen) ? undefined : 'fen is not where the source leads';
}

function isShown(replay: ChessReplay, fen: string): boolean {
	const reached = replay.positions[replay.cursor];

	return undefined !== reached && ChessFen.serialize(reached) === fen;
}
