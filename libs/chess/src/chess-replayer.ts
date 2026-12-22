import { ChessBoard } from './chess-board';
import { ChessNotation } from './chess-notation';
import { ChessMoveRecord, ChessPosition, ChessReplay } from './chess.type';

const UCI_PATTERN = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

export interface ChessReplayDraft extends ChessReplay {
	readonly positions: ChessPosition[];
	readonly moves: ChessMoveRecord[];
	cursor: number;
}

export abstract class ChessReplayer {
	static start(position: ChessPosition): ChessReplayDraft {
		return { positions: [position], moves: [], cursor: 0 };
	}

	static fork(draft: ChessReplayDraft, cursor: number): ChessReplayDraft {
		return { positions: [...draft.positions], moves: [...draft.moves], cursor };
	}

	static play(draft: ChessReplayDraft, notation: string): boolean {
		const position = draft.positions[draft.cursor];
		const move =
			undefined !== position && UCI_PATTERN.test(notation)
				? ChessNotation.parse(position, notation)
				: undefined;

		if (undefined === position || undefined === move) {
			return false;
		}

		draft.positions.length = draft.cursor + 1;
		draft.moves.length = draft.cursor;
		draft.positions.push(ChessBoard.apply(position, move));
		draft.moves.push({
			...move,
			san: ChessNotation.describe(position, move),
			fullmoveNumber: position.fullmoveNumber,
		});
		draft.cursor += 1;

		return true;
	}

	static step(draft: ChessReplayDraft, step: number): boolean {
		const target = draft.cursor + step;

		if (!Number.isInteger(step) || 0 === step || !this.isOnLine(draft, target)) {
			return false;
		}

		draft.cursor = target;

		return true;
	}

	static isOnLine(draft: ChessReplayDraft, cursor: number): boolean {
		return 0 <= cursor && cursor < draft.positions.length;
	}
}
