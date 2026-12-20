import { ChessBoard } from './chess-board';
import { ChessNotation } from './chess-notation';
import { ChessMoveRecord, ChessPosition } from './chess.type';

const UCI_PATTERN = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

export interface ChessLineWalk {
	readonly positions: ChessPosition[];
	readonly moves: ChessMoveRecord[];
	cursor: number;
}

export abstract class ChessLineWalker {
	static start(position: ChessPosition): ChessLineWalk {
		return { positions: [position], moves: [], cursor: 0 };
	}

	static fork(walk: ChessLineWalk, cursor: number): ChessLineWalk {
		return { positions: [...walk.positions], moves: [...walk.moves], cursor };
	}

	static play(walk: ChessLineWalk, notation: string): boolean {
		const position = walk.positions[walk.cursor];
		const move =
			undefined !== position && UCI_PATTERN.test(notation)
				? ChessNotation.parse(position, notation)
				: undefined;

		if (undefined === position || undefined === move) {
			return false;
		}

		walk.positions.length = walk.cursor + 1;
		walk.moves.length = walk.cursor;
		walk.positions.push(ChessBoard.apply(position, move));
		walk.moves.push({
			...move,
			san: ChessNotation.describe(position, move),
			fullmoveNumber: position.fullmoveNumber,
		});
		walk.cursor += 1;

		return true;
	}

	static step(walk: ChessLineWalk, event: number): boolean {
		const target = walk.cursor + event;

		if (!Number.isInteger(event) || 0 === event || !this.isOnLine(walk, target)) {
			return false;
		}

		walk.cursor = target;

		return true;
	}

	static isOnLine(walk: ChessLineWalk, cursor: number): boolean {
		return 0 <= cursor && cursor < walk.positions.length;
	}
}
