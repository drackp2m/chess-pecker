import { describe, expect, it } from 'vitest';

import { ChessNotation } from './chess-notation';
import { ChessPgn } from './chess-pgn';
import { INITIAL_FEN } from './chess.constant';
import { PgnEntry, PgnGame } from './chess.type';

function requireGame(entry: PgnEntry | undefined): PgnGame {
	if ('game' !== entry?.kind) {
		throw new Error(`expected a game, got ${JSON.stringify(entry)}`);
	}

	return entry;
}

function sans(entry: PgnEntry | undefined): string[] {
	return requireGame(entry).moves.map((move) => move.san);
}

describe('ChessPgn.read', () => {
	it('reports a move that is not legal where it is played', () => {
		const [entry] = ChessPgn.read('[Event "Bad"]\n\n1. e4 e5 2. Ke3 *');

		expect(entry).toEqual({
			kind: 'failure',
			headers: { Event: 'Bad' },
			reason: 'illegal-move',
			token: 'Ke3',
		});
	});

	it('reports a starting position that is not a legal one', () => {
		const fen = '8/8/8/8/8/8/8/8 w - - 0 1';
		const [entry] = ChessPgn.read(`[SetUp "1"]\n[FEN "${fen}"]\n\n1. e4 *`);

		expect(entry).toEqual({
			kind: 'failure',
			headers: { SetUp: '1', FEN: fen },
			reason: 'invalid-fen',
			token: fen,
		});
	});

	it('keeps reading the games after one that fails', () => {
		const entries = ChessPgn.read('[Event "Bad"]\n1. e5 *\n\n[Event "Good"]\n1. e4 *');

		expect(entries.map((entry) => entry.kind)).toEqual(['failure', 'game']);
		expect(sans(entries[1])).toEqual(['e4']);
	});

	it('returns nothing for a text without headers or moves', () => {
		expect(ChessPgn.read('  \n\n ')).toEqual([]);
	});

	it('reads the headers, the main line and the result', () => {
		const pgn = [
			'[Event "Casual"]',
			'[White "Ana"]',
			'[Black "Bea"]',
			'[Result "1-0"]',
			'',
			'1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0',
		].join('\n');
		const game = requireGame(ChessPgn.read(pgn)[0]);

		expect(game.headers).toEqual({ Event: 'Casual', White: 'Ana', Black: 'Bea', Result: '1-0' });
		expect(game.startFen).toBe(INITIAL_FEN);
		expect(game.moves.map((move) => move.san)).toEqual([
			'e4',
			'e5',
			'Qh5',
			'Nc6',
			'Bc4',
			'Nf6',
			'Qxf7#',
		]);
		expect(game.moves.map((move) => move.fullmoveNumber)).toEqual([1, 1, 2, 2, 3, 3, 4]);
		expect(game.moves.map((move) => ChessNotation.describeLong(move)).slice(0, 2)).toEqual([
			'e2e4',
			'e7e5',
		]);
		expect(game.result).toBe('1-0');
	});

	it('leaves out comments, variations, annotations and move numbers', () => {
		const pgn = [
			'1. e4 {best by test} e5 $1 2. Nf3 (2. f4 exf4 (2... d5) 3. Nf3) 2... Nc6 ; a remark',
			'3.Bb5 !? a6 *',
		].join('\n');
		const entries = ChessPgn.read(pgn);

		expect(sans(entries[0])).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']);
		expect(requireGame(entries[0]).result).toBe('*');
	});

	it('reads the time of each move of the main line', () => {
		const pgn = [
			'{[%clk 0:10:00]} 1. e4 {[%eval 0.2] [%clk 0:09:58.3]} (1. d4 {[%clk 0:01:00]})',
			'1... e5 {a remark} 2. Nf3 {[%clk 9:50]} {[%emt 8.5]} *',
		].join('\n');

		expect(requireGame(ChessPgn.read(pgn)[0]).times).toEqual([
			{ clockMs: 598_300 },
			{},
			{ clockMs: 590_000, tookMs: 8_500 },
		]);
	});

	it('has no times when no move brings its own', () => {
		expect(requireGame(ChessPgn.read('1. e4 {good} e5 *')[0])).not.toHaveProperty('times');
	});

	it('starts from the position of the FEN header', () => {
		const fen = '4k3/8/8/8/8/8/4P3/4K3 b - - 0 1';
		const game = requireGame(ChessPgn.read(`[SetUp "1"]\n[FEN "${fen}"]\n\n1... Kd7 2. e4 *`)[0]);

		expect(game.startFen).toBe(fen);
		expect(game.moves.map((move) => move.san)).toEqual(['Kd7', 'e4']);
		expect(game.moves.map((move) => move.fullmoveNumber)).toEqual([1, 2]);
	});

	it('reads a position without moves', () => {
		const fen = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1';
		const game = requireGame(ChessPgn.read(`[SetUp "1"]\n[FEN "${fen}"]\n\n*`)[0]);

		expect(game.startFen).toBe(fen);
		expect(game.moves).toEqual([]);
	});

	it('returns every game of a file with several', () => {
		const pgn = [
			'[Event "One"]',
			'[Result "0-1"]',
			'',
			'1. f3 e5 2. g4 Qh4# 0-1',
			'',
			'[Event "Two"]',
			'',
			'1. d4 d5 1/2-1/2',
			'[Event "Three"]',
			'1. c4 *',
		].join('\n');
		const entries = ChessPgn.read(pgn);

		expect(entries.map((entry) => requireGame(entry).headers['Event'])).toEqual([
			'One',
			'Two',
			'Three',
		]);
		expect(entries.map((entry) => requireGame(entry).result)).toEqual(['0-1', '1/2-1/2', '*']);
		expect(sans(entries[0])).toEqual(['f3', 'e5', 'g4', 'Qh4#']);
		expect(sans(entries[1])).toEqual(['d4', 'd5']);
	});

	it('splits games without a result at the next headers and takes it from the header', () => {
		const entries = ChessPgn.read(
			'[Event "A"]\n[Result "1-0"]\n1. e4 e5\n[Event "B"]\n1. d4\n[Event "C"]\n1. c4',
		);

		expect(entries.map((entry) => requireGame(entry).result)).toEqual(['1-0', '*', '*']);
		expect(entries.map((entry) => sans(entry))).toEqual([['e4', 'e5'], ['d4'], ['c4']]);
	});

	it('unescapes quotes and backslashes in header values', () => {
		const game = requireGame(ChessPgn.read('[White "Ana \\"la Torre\\" \\\\ Pérez"]\n*')[0]);

		expect(game.headers['White']).toBe('Ana "la Torre" \\ Pérez');
	});

	it('tells castling written with zeros from a result', () => {
		const entries = ChessPgn.read('1. e4 e5 2. Nf3 Nf6 3. Bc4 Bc5 4. 0-0 0-0 1-0');

		expect(sans(entries[0])).toEqual(['e4', 'e5', 'Nf3', 'Nf6', 'Bc4', 'Bc5', 'O-O', 'O-O']);
		expect(requireGame(entries[0]).result).toBe('1-0');
	});
});

describe('ChessPgn.scan', () => {
	function keyOf(pgn: string): string | undefined {
		return [...ChessPgn.scan(pgn)][0]?.key;
	}

	it('finds nothing in a text without headers or moves', () => {
		expect([...ChessPgn.scan('  \n\n ')]).toEqual([]);
	});

	it('outlines a game that cannot be played, because it plays none', () => {
		const [outline] = ChessPgn.scan('[Event "Bad"]\n1. e5 *');

		expect(outline?.headers).toEqual({ Event: 'Bad' });
	});

	it('says where each game is, so it can be read on its own', () => {
		const pgn = [
			'[Event "One"]',
			'1. f3 {a ( in a comment} e5 (1... d5 0-1) 2. g4 Qh4# 0-1',
			'',
			'[Event "Two"]',
			'1. d4 d5',
			'[Event "Three"]',
			'1. c4 *',
		].join('\n');
		const alone = [...ChessPgn.scan(pgn)].flatMap(({ start, end }) =>
			ChessPgn.read(pgn.slice(start, end)),
		);

		expect(alone).toEqual(ChessPgn.read(pgn));
		expect(alone).toHaveLength(3);
	});

	it('keeps the time of the last move in a game without a result', () => {
		const pgn = '1. e4 {[%clk 0:01:00]} e5 {[%clk 0:00:59]}\n[Event "Two"]\n1. d4 *';
		const { start, end } = [...ChessPgn.scan(pgn)][0] ?? { start: 0, end: 0 };

		expect(requireGame(ChessPgn.read(pgn.slice(start, end))[0]).times).toEqual([
			{ clockMs: 60_000 },
			{ clockMs: 59_000 },
		]);
	});

	it('gives the same key to a game with other comments, variations, marks or spacing', () => {
		const plain = '[White "Ana"]\n[Black "Bea"]\n\n1. e4 e5 2. Nf3 1-0';
		const noted =
			'[Black "Bea"]\n[White "Ana"]\n1.e4! {[%clk 0:03:00]} 1... e5 $2 (1... c5) 2.Nf3?! 1-0';

		expect(keyOf(noted)).toBe(keyOf(plain));
	});

	it('gives another key to other headers or other moves', () => {
		const key = keyOf('[White "Ana"]\n1. e4 e5 *');

		expect(keyOf('[White "Eva"]\n1. e4 e5 *')).not.toBe(key);
		expect(keyOf('[White "Ana"]\n1. e4 c5 *')).not.toBe(key);
	});
});
