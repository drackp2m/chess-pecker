import { ChessFen } from './chess-fen';
import { ChessMoveGenerator } from './chess-move-generator';
import { ChessNotation } from './chess-notation';
import { ChessReplayer } from './chess-replayer';
import {
	ChessEvent,
	ChessMove,
	ChessRecordAnchor,
	ChessReplay,
	ChessReplayResult,
	MatchStatus,
} from './chess.type';

/**
 * What happened on a board, in the order it happened: a UCI move is played where the line
 * stands, and a number walks the line that many plies, back or forward. The record only
 * grows, so taking a move back never rewrites what was already written.
 */
export abstract class ChessRecord {
	static walk(record: readonly ChessEvent[], step: number): ChessEvent[] {
		const last = record.at(-1);

		if (0 === step) {
			return [...record];
		}

		return 'number' === typeof last && 0 < last * step
			? [...record.slice(0, -1), last + step]
			: [...record, step];
	}

	static append(record: readonly ChessEvent[], step: number, move: ChessMove): ChessEvent[] {
		return [...this.walk(record, step), ChessNotation.describeLong(move)];
	}

	static replay(startFen: string, record: readonly ChessEvent[]): ChessReplayResult {
		if (!ChessFen.isValid(startFen)) {
			return { kind: 'failure', reason: 'invalid-fen', index: -1 };
		}

		const draft = ChessReplayer.start(ChessFen.parse(startFen));

		for (const [index, event] of record.entries()) {
			const isApplied =
				'string' === typeof event
					? ChessReplayer.play(draft, event)
					: ChessReplayer.step(draft, event);

			if (!isApplied) {
				return {
					kind: 'failure',
					reason: 'string' === typeof event ? 'illegal-move' : 'invalid-step',
					index,
				};
			}
		}

		return { kind: 'replay', ...draft };
	}

	static endAt(record: readonly ChessEvent[]): number {
		return record.reduce<number>((at, event) => at + this.sizeOf(event), 0);
	}

	static plies(record: readonly ChessEvent[]): number {
		let cursor = 0;
		let plies = 0;

		for (const event of record) {
			cursor += 'number' === typeof event ? event : 1;
			plies = 'number' === typeof event ? plies : cursor;
		}

		return plies;
	}

	static cut(record: readonly ChessEvent[], at: number): ChessEvent[] {
		const kept: ChessEvent[] = [];
		let left = at;

		for (const event of record) {
			if (0 >= left) {
				break;
			}

			const size = this.sizeOf(event);

			kept.push('number' === typeof event && left < size ? Math.sign(event) * left : event);
			left -= size;
		}

		return kept;
	}

	static locate(record: readonly ChessEvent[], line: readonly string[]): ChessRecordAnchor {
		const walked: string[] = [];
		let cursor = 0;
		let at = 0;
		let anchor = { at: 0, plies: 0 };

		for (const step of record.flatMap((event) => this.looseSteps(event))) {
			if ('string' === typeof step) {
				walked.length = cursor;
				walked.push(step);
				cursor += 1;
			} else {
				cursor += step;
			}

			at += 1;

			if (anchor.plies <= cursor && this.isStartOf(walked, cursor, line)) {
				anchor = { at, plies: cursor };
			}
		}

		return { at: anchor.at, moves: line.slice(anchor.plies) };
	}

	static status(replay: ChessReplay): MatchStatus {
		const last = replay.positions.at(-1) ?? ChessFen.initial();

		return ChessMoveGenerator.status(last, replay.positions.slice(0, -1));
	}

	private static looseSteps(event: ChessEvent): ChessEvent[] {
		return 'string' === typeof event
			? [event]
			: Array.from({ length: Math.abs(event) }, () => Math.sign(event));
	}

	private static isStartOf(
		walked: readonly string[],
		cursor: number,
		line: readonly string[],
	): boolean {
		return (
			cursor <= line.length && walked.slice(0, cursor).every((move, ply) => move === line[ply])
		);
	}

	private static sizeOf(event: ChessEvent): number {
		return 'number' === typeof event && 0 !== event ? Math.abs(event) : 1;
	}
}
