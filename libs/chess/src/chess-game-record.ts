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
	readonly positions: ChessPosition[];
	readonly moves: ChessMoveRecord[];
	cursor: number;
}

/**
 * What happened to a game, in the order it happened: a UCI move is played where the line
 * stands, and a number walks the line that many plies, back or forward. The record only
 * grows, so taking a move back never rewrites what was already written.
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

		const state: ReplayCursor = { positions: [ChessFen.parse(startFen)], moves: [], cursor: 0 };

		for (const [at, event] of record.entries()) {
			const isApplied =
				'string' === typeof event ? this.play(state, event) : this.step(state, event);

			if (!isApplied) {
				return {
					kind: 'failure',
					reason: 'string' === typeof event ? 'illegal-move' : 'invalid-step',
					at,
				};
			}
		}

		return { kind: 'line', positions: state.positions, moves: state.moves, cursor: state.cursor };
	}

	static units(record: readonly ChessGameEvent[]): number {
		return record.reduce<number>((total, event) => total + this.unitsOf(event), 0);
	}

	static cut(record: readonly ChessGameEvent[], units: number): ChessGameEvent[] {
		const kept: ChessGameEvent[] = [];
		let left = units;

		for (const event of record) {
			if (0 >= left) {
				break;
			}

			const size = this.unitsOf(event);

			kept.push('number' === typeof event && left < size ? Math.sign(event) * left : event);
			left -= size;
		}

		return kept;
	}

	static status(line: ChessGameLine): MatchStatus {
		const last = line.positions.at(-1) ?? ChessFen.initial();

		return ChessMoveGenerator.status(last, line.positions.slice(0, -1));
	}

	private static play(state: ReplayCursor, notation: string): boolean {
		const position = state.positions[state.cursor];
		const move =
			undefined !== position && UCI_PATTERN.test(notation)
				? ChessNotation.parse(position, notation)
				: undefined;

		if (undefined === position || undefined === move) {
			return false;
		}

		state.positions.length = state.cursor + 1;
		state.moves.length = state.cursor;
		state.positions.push(ChessBoard.apply(position, move));
		state.moves.push({
			...move,
			san: ChessNotation.describe(position, move),
			fullmoveNumber: position.fullmoveNumber,
		});
		state.cursor += 1;

		return true;
	}

	private static step(state: ReplayCursor, event: number): boolean {
		const target = state.cursor + event;
		const isWalk = Number.isInteger(event) && 0 !== event && 0 <= target;

		if (!isWalk || state.positions.length <= target) {
			return false;
		}

		state.cursor = target;

		return true;
	}

	private static unitsOf(event: ChessGameEvent): number {
		return 'number' === typeof event && 0 !== event ? Math.abs(event) : 1;
	}
}
