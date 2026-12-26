import { ChessPgnTime } from './chess-pgn-time';
import { INITIAL_FEN } from './chess.constant';
import { ChessMoveRecord, PgnDocument, PgnHeaders } from './chess.type';

const LINE_WIDTH = 80;

const ROSTER: PgnHeaders = {
	Event: '?',
	Site: '?',
	Date: '????.??.??',
	Round: '?',
	White: '?',
	Black: '?',
	Result: '*',
};

const HEADER_NAME = /^\w+$/;

export abstract class ChessPgnWriter {
	static write(game: PgnDocument): string {
		const headers = Object.entries(this.headersOf(game))
			.filter(([name]) => HEADER_NAME.test(name))
			.map(([name, value]) => `[${name} "${this.escape(value)}"]`);

		return `${headers.join('\n')}\n\n${this.wrap(this.movetext(game))}\n`;
	}

	private static headersOf({ headers, startFen, result }: PgnDocument): PgnHeaders {
		const { SetUp: _setUp, FEN: _fen, ...rest } = headers;

		return {
			...ROSTER,
			...rest,
			Result: result,
			...(INITIAL_FEN === startFen ? {} : { SetUp: '1', FEN: startFen }),
		};
	}

	private static escape(value: string): string {
		return value.replace(/\s+/g, ' ').replace(/["\\]/g, (character) => `\\${character}`);
	}

	private static movetext({ moves, times = [], result }: PgnDocument): string[] {
		const comments = moves.map((_, index) => ChessPgnTime.write(times[index] ?? {}));

		return [
			...moves.flatMap((move, index) => [
				...this.numberOf(move, 0 === index || 0 < (comments[index - 1]?.length ?? 0)),
				move.san,
				...(comments[index] ?? []),
			]),
			result,
		];
	}

	private static numberOf(move: ChessMoveRecord, isApart: boolean): string[] {
		const number = move.fullmoveNumber.toString();

		if ('white' === move.color) {
			return [`${number}.`];
		}

		return isApart ? [`${number}...`] : [];
	}

	private static wrap(words: readonly string[]): string {
		const lines: string[] = [];
		let line = '';

		for (const word of words) {
			if ('' !== line && LINE_WIDTH < line.length + 1 + word.length) {
				lines.push(line);
				line = '';
			}

			line = '' === line ? word : `${line} ${word}`;
		}

		return [...lines, line].join('\n');
	}
}
