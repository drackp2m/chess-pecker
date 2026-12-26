import { ChessBoard } from './chess-board';
import { ChessFen } from './chess-fen';
import { ChessNotation } from './chess-notation';
import { ChessPgnKey } from './chess-pgn-key';
import { ChessPgnTime } from './chess-pgn-time';
import { INITIAL_FEN } from './chess.constant';
import {
	ChessMoveRecord,
	ChessPosition,
	PgnEntry,
	PgnHeaders,
	PgnMoveTime,
	PgnOutline,
	PgnResult,
} from './chess.type';

const SKIPPED: readonly RegExp[] = [
	/\s+/y,
	/[;%][^\n]*/y,
	/\$\d+|[!?]+/y,
	/\d+(?:\.+|(?=[\s(){};]|$))/y,
];
const COMMENT = /\{([^}]*)\}?/y;
const HEADER = /\[\s*(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]/y;
const RESULT = /(?:1-0|0-1|1\/2-1\/2|\*)(?=[\s(){}[\];]|$)/y;
const SYMBOL = /[^\s(){}[\];]+|[\s\S]/y;
const RESULTS: readonly string[] = ['1-0', '0-1', '1/2-1/2', '*'];

type PgnToken =
	| { readonly kind: 'header'; readonly name: string; readonly value: string }
	| { readonly kind: 'time'; readonly time: PgnMoveTime }
	| { readonly kind: 'open' }
	| { readonly kind: 'close' }
	| { readonly kind: 'result'; readonly value: PgnResult }
	| { readonly kind: 'symbol'; readonly value: string };

interface PgnRead {
	readonly token: PgnToken | undefined;
	readonly length: number;
}

interface PgnSpan {
	readonly token: PgnToken;
	readonly start: number;
	readonly end: number;
}

interface PgnDraft {
	readonly headers: Record<string, string>;
	readonly moves: string[];
	readonly times: Map<number, PgnMoveTime>;
	result: PgnResult | undefined;
	depth: number;
	start: number | undefined;
	end: number;
}

interface PgnPlay {
	readonly moves: ChessMoveRecord[];
	readonly illegal: string | undefined;
}

export abstract class ChessPgn {
	static read(pgn: string): PgnEntry[] {
		return Array.from(this.drafts(pgn), (draft) => this.resolve(draft));
	}

	static *scan(pgn: string): Generator<PgnOutline> {
		for (const draft of this.drafts(pgn)) {
			yield {
				headers: { ...draft.headers },
				key: ChessPgnKey.of(draft.headers, draft.moves),
				start: draft.start ?? draft.end,
				end: draft.end,
			};
		}
	}

	private static *drafts(pgn: string): Generator<PgnDraft> {
		let draft = this.emptyDraft();

		for (const { token, start, end } of this.tokenize(pgn)) {
			if ('header' === token.kind && 0 < draft.moves.length) {
				yield draft;
				draft = this.emptyDraft();
			}

			this.absorb(draft, token);
			draft.start ??= start;
			draft.end = end;

			if (undefined !== draft.result) {
				yield draft;
				draft = this.emptyDraft();
			}
		}

		if (0 < draft.moves.length || 0 < Object.keys(draft.headers).length) {
			yield draft;
		}
	}

	private static emptyDraft(): PgnDraft {
		return {
			headers: Object.create(null) as Record<string, string>,
			moves: [],
			times: new Map(),
			result: undefined,
			depth: 0,
			start: undefined,
			end: 0,
		};
	}

	private static *tokenize(pgn: string): Generator<PgnSpan> {
		let index = 0;

		while (index < pgn.length) {
			const { token, length } = this.readToken(pgn, index);
			const start = index;

			index += length;

			if (undefined !== token) {
				yield { token, start, end: index };
			}
		}
	}

	private static readToken(pgn: string, index: number): PgnRead {
		for (const pattern of SKIPPED) {
			const skipped = this.match(pattern, pgn, index);

			if (undefined !== skipped) {
				return { token: undefined, length: skipped[0].length };
			}
		}

		const comment = this.match(COMMENT, pgn, index);

		if (undefined !== comment) {
			const time = ChessPgnTime.read(comment[1] ?? '');

			return {
				token: undefined === time ? undefined : { kind: 'time', time },
				length: comment[0].length,
			};
		}

		return this.readHeader(pgn, index) ?? this.readMovetext(pgn, index);
	}

	private static readHeader(pgn: string, index: number): PgnRead | undefined {
		const header = this.match(HEADER, pgn, index);

		if (undefined === header) {
			return undefined;
		}

		const value = (header[2] ?? '').replace(/\\(["\\])/g, '$1');

		return { token: { kind: 'header', name: header[1] ?? '', value }, length: header[0].length };
	}

	private static readMovetext(pgn: string, index: number): PgnRead {
		const char = pgn.charAt(index);

		if ('(' === char) {
			return { token: { kind: 'open' }, length: 1 };
		}

		if (')' === char) {
			return { token: { kind: 'close' }, length: 1 };
		}

		const result = this.match(RESULT, pgn, index);

		if (undefined !== result) {
			return { token: { kind: 'result', value: result[0] as PgnResult }, length: result[0].length };
		}

		const symbol = this.match(SYMBOL, pgn, index)?.[0] ?? char;

		return { token: { kind: 'symbol', value: symbol }, length: symbol.length };
	}

	private static match(pattern: RegExp, text: string, index: number): RegExpExecArray | undefined {
		pattern.lastIndex = index;

		return pattern.exec(text) ?? undefined;
	}

	private static absorb(draft: PgnDraft, token: PgnToken): void {
		if ('header' === token.kind) {
			draft.headers[token.name] = token.value;
		} else if ('open' === token.kind) {
			draft.depth += 1;
		} else if ('close' === token.kind) {
			draft.depth = Math.max(0, draft.depth - 1);
		} else if (0 === draft.depth && 'result' === token.kind) {
			draft.result = token.value;
		} else if (0 === draft.depth && 'symbol' === token.kind) {
			draft.moves.push(token.value);
		} else if (0 === draft.depth && 'time' === token.kind && 0 < draft.moves.length) {
			const ply = draft.moves.length - 1;

			draft.times.set(ply, { ...draft.times.get(ply), ...token.time });
		}
	}

	private static resolve(draft: PgnDraft): PgnEntry {
		const headers: PgnHeaders = { ...draft.headers };
		const fen = headers['FEN'] ?? INITIAL_FEN;

		if (!ChessFen.isValid(fen)) {
			return { kind: 'failure', headers, reason: 'invalid-fen', token: fen };
		}

		const start = ChessFen.parse(fen);
		const { moves, illegal } = this.play(start, draft.moves);

		if (undefined !== illegal) {
			return { kind: 'failure', headers, reason: 'illegal-move', token: illegal };
		}

		return {
			kind: 'game',
			headers,
			startFen: ChessFen.serialize(start),
			moves,
			...(0 === draft.times.size
				? {}
				: { times: moves.map((_, ply) => draft.times.get(ply) ?? {}) }),
			result: draft.result ?? this.headerResult(headers),
		};
	}

	private static play(start: ChessPosition, notations: readonly string[]): PgnPlay {
		const moves: ChessMoveRecord[] = [];
		let position = start;
		let illegal: string | undefined;

		for (const notation of notations) {
			const move = ChessNotation.parse(position, notation);

			if (undefined === move) {
				illegal = notation;

				break;
			}

			moves.push({
				...move,
				san: ChessNotation.describe(position, move),
				fullmoveNumber: position.fullmoveNumber,
			});
			position = ChessBoard.apply(position, move);
		}

		return { moves, illegal };
	}

	private static headerResult(headers: PgnHeaders): PgnResult {
		const result = headers['Result'];

		return undefined !== result && RESULTS.includes(result) ? (result as PgnResult) : '*';
	}
}
