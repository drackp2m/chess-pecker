import { ChessBoard } from './chess-board';
import { ChessFen } from './chess-fen';
import { ChessMoveGenerator } from './chess-move-generator';
import { ChessNotation } from './chess-notation';
import {
	ChessGameEvent,
	ChessGameLine,
	ChessGameReplay,
	ChessMove,
	ChessMoveRecord,
	ChessPosition,
	MatchStatus,
} from './chess.type';

const UCI_PATTERN = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

interface ReplayCursor {
	readonly positions: readonly ChessPosition[];
	readonly moves: readonly ChessMoveRecord[];
	readonly cursor: number;
}

/**
 * What happened to a game, in the order it happened: a UCI move is played where the line
 * stands, and a negative number takes that many plies back before the move that follows it.
 * The record only grows, so taking a move back never rewrites what was already written.
 */
export abstract class ChessGameRecord {
	static append(
		record: readonly ChessGameEvent[],
		from: number,
		length: number,
		move: ChessMove,
	): ChessGameEvent[] {
		const notation = ChessNotation.describeLong(move);

		return from < length ? [...record, from - length, notation] : [...record, notation];
	}

	static replay(startFen: string, record: readonly ChessGameEvent[]): ChessGameReplay {
		if (!ChessFen.isValid(startFen)) {
			return { kind: 'failure', reason: 'invalid-fen', at: -1 };
		}

		let state: ReplayCursor = { positions: [ChessFen.parse(startFen)], moves: [], cursor: 0 };

		for (const [at, event] of record.entries()) {
			const next =
				'string' === typeof event
					? this.play(state, event)
					: this.step(state, event, record[at + 1]);

			if (undefined === next) {
				return {
					kind: 'failure',
					reason: 'string' === typeof event ? 'illegal-move' : 'invalid-step',
					at,
				};
			}

			state = next;
		}

		return { kind: 'line', positions: state.positions, moves: state.moves };
	}

	static status(line: ChessGameLine): MatchStatus {
		const last = line.positions.at(-1) ?? ChessFen.initial();

		return ChessMoveGenerator.status(last, line.positions.slice(0, -1));
	}

	private static play(state: ReplayCursor, notation: string): ReplayCursor | undefined {
		const position = state.positions[state.cursor];
		const move =
			undefined !== position && UCI_PATTERN.test(notation)
				? ChessNotation.parse(position, notation)
				: undefined;

		if (undefined === position || undefined === move) {
			return undefined;
		}

		const record: ChessMoveRecord = {
			...move,
			san: ChessNotation.describe(position, move),
			fullmoveNumber: position.fullmoveNumber,
		};

		return {
			positions: [...state.positions.slice(0, state.cursor + 1), ChessBoard.apply(position, move)],
			moves: [...state.moves.slice(0, state.cursor), record],
			cursor: state.cursor + 1,
		};
	}

	private static step(
		state: ReplayCursor,
		event: number,
		next: ChessGameEvent | undefined,
	): ReplayCursor | undefined {
		const isTakeBack = Number.isInteger(event) && 0 > event && 0 <= state.cursor + event;

		if (!isTakeBack || 'string' !== typeof next) {
			return undefined;
		}

		return { ...state, cursor: state.cursor + event };
	}
}
