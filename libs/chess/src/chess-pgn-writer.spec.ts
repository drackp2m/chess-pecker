import { describe, expect, it } from 'vitest';

import { ChessPgn } from './chess-pgn';
import { ChessPgnWriter } from './chess-pgn-writer';
import { INITIAL_FEN } from './chess.constant';
import { PgnDocument } from './chess.type';

const ENDGAME = '4k3/8/8/8/8/8/4P3/4K3 b - - 0 1';

function documentOf(pgn: string): PgnDocument {
	const [entry] = ChessPgn.read(pgn);

	if ('game' !== entry?.kind) {
		throw new Error(`expected a game, got ${JSON.stringify(entry)}`);
	}

	const { headers, startFen, moves, result } = entry;

	return { headers, startFen, moves, result };
}

describe('ChessPgnWriter.write', () => {
	it('fills in the headers every game carries when it has none', () => {
		const pgn = ChessPgnWriter.write({
			headers: {},
			startFen: INITIAL_FEN,
			moves: [],
			result: '*',
		});

		expect(pgn).toBe(
			[
				'[Event "?"]',
				'[Site "?"]',
				'[Date "????.??.??"]',
				'[Round "?"]',
				'[White "?"]',
				'[Black "?"]',
				'[Result "*"]',
				'',
				'*',
				'',
			].join('\n'),
		);
	});

	it('leaves out a header that could not be read back', () => {
		const pgn = ChessPgnWriter.write({ ...documentOf('*'), headers: { 'Not a name': 'x' } });

		expect(pgn).not.toContain('Not a name');
	});

	it('keeps the other headers after the usual ones, and writes the result it is given', () => {
		const game = documentOf('[ECO "C20"]\n[Result "0-1"]\n[White "Ana"]\n1. e4 e5 1-0');
		const lines = ChessPgnWriter.write(game).split('\n');

		expect(lines.indexOf('[White "Ana"]')).toBeLessThan(lines.indexOf('[ECO "C20"]'));
		expect(lines).toContain('[Result "1-0"]');
		expect(lines.at(-2)).toBe('1. e4 e5 1-0');
	});

	it('writes a position without moves, with its FEN', () => {
		const pgn = ChessPgnWriter.write({ headers: {}, startFen: ENDGAME, moves: [], result: '*' });

		expect(pgn).toContain(`[SetUp "1"]\n[FEN "${ENDGAME}"]\n\n*\n`);
	});

	it('drops the FEN of a game that starts where every game does', () => {
		const pgn = ChessPgnWriter.write(documentOf(`[SetUp "1"]\n[FEN "${INITIAL_FEN}"]\n1. e4 *`));

		expect(pgn).not.toContain('FEN');
		expect(pgn).not.toContain('SetUp');
	});

	it('numbers the first move when black plays it', () => {
		const game = documentOf(`[SetUp "1"]\n[FEN "${ENDGAME}"]\n1... Kd7 2. e4 Kd6 *`);

		expect(ChessPgnWriter.write(game)).toContain('\n\n1... Kd7 2. e4 Kd6 *\n');
	});

	it('writes the times of each move to the tenth, and numbers the move after them', () => {
		const game = documentOf('1. e4 e5 2. Nf3 *');
		const times = [{ clockMs: 3_598_250, tookMs: 1_700 }, { tookMs: 60_000 }];

		expect(ChessPgnWriter.write({ ...game, times }).split('\n\n')[1]).toBe(
			['1. e4 {[%clk 0:59:58.3] [%emt 0:00:01.7]} 1... e5 {[%emt 0:01:00.0]} 2. Nf3 *', ''].join(
				'\n',
			),
		);
	});

	it('writes no line longer than eighty characters', () => {
		const shuffle = '1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 5. Nf3 Nf6 6. Ng1 Ng8';
		const game = documentOf(`${shuffle} 7. Nf3 Nf6 8. Ng1 Ng8 9. Nf3 Nf6 10. Ng1 Ng8 1/2-1/2`);
		const lines = ChessPgnWriter.write(game).split('\n');

		expect(Math.max(...lines.map((line) => line.length))).toBeLessThanOrEqual(80);
		expect(documentOf(lines.join('\n')).moves).toEqual(game.moves);
	});

	it('writes what the reader reads back, quotes and backslashes included', () => {
		const game = documentOf('[White "Ana \\"la Torre\\" \\\\ Pérez"]\n1. f3 e5 2. g4 Qh4# 0-1');
		const again = documentOf(ChessPgnWriter.write(game));

		expect(again.headers['White']).toBe('Ana "la Torre" \\ Pérez');
		expect(again.moves).toEqual(game.moves);
		expect(again.result).toBe('0-1');
	});
});
