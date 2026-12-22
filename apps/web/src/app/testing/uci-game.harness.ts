import { ChessFen, ChessPosition, ChessRecord } from '@chesspecker/chess';

import { UciGame } from '@app/page/play/service/uci-engine';

export interface PlayedGame {
	readonly game: UciGame;
	readonly position: ChessPosition;
}

export function playGame(
	notations: readonly string[],
	start: ChessPosition = ChessFen.initial(),
): PlayedGame {
	const replay = ChessRecord.replay(ChessFen.serialize(start), notations);

	if ('failure' === replay.kind) {
		throw new Error(`${replay.reason} at ${replay.index.toString()}`);
	}

	return { game: { start, moves: replay.moves }, position: replay.positions.at(-1) ?? start };
}
