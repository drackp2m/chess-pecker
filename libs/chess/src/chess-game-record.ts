import { ChessFen } from './chess-fen';
import { ChessLineWalker } from './chess-line-walk';
import { ChessMoveGenerator } from './chess-move-generator';
import { ChessNotation } from './chess-notation';
import {
	ChessGameEvent,
	ChessGameLine,
	ChessGameReplay,
	ChessMove,
	MatchStatus,
} from './chess.type';

/**
 * What happened to a game, in the order it happened: a UCI move is played where the line
 * stands, and a number walks the line that many plies, back or forward. The record only
 * grows, so taking a move back never rewrites what was already written.
 */
export abstract class ChessGameRecord {
	static walk(record: readonly ChessGameEvent[], step: number): ChessGameEvent[] {
		const last = record.at(-1);

		if (0 === step) {
			return [...record];
		}

		return 'number' === typeof last && 0 < last * step
			? [...record.slice(0, -1), last + step]
			: [...record, step];
	}

	static append(
		record: readonly ChessGameEvent[],
		step: number,
		move: ChessMove,
	): ChessGameEvent[] {
		return [...this.walk(record, step), ChessNotation.describeLong(move)];
	}

	static replay(startFen: string, record: readonly ChessGameEvent[]): ChessGameReplay {
		if (!ChessFen.isValid(startFen)) {
			return { kind: 'failure', reason: 'invalid-fen', at: -1 };
		}

		const state = ChessLineWalker.start(ChessFen.parse(startFen));

		for (const [at, event] of record.entries()) {
			const isApplied =
				'string' === typeof event
					? ChessLineWalker.play(state, event)
					: ChessLineWalker.step(state, event);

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

	static plies(record: readonly ChessGameEvent[]): number {
		let cursor = 0;
		let plies = 0;

		for (const event of record) {
			cursor += 'number' === typeof event ? event : 1;
			plies = 'number' === typeof event ? plies : cursor;
		}

		return plies;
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

	private static unitsOf(event: ChessGameEvent): number {
		return 'number' === typeof event && 0 !== event ? Math.abs(event) : 1;
	}
}
