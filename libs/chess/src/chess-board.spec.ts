import { describe, expect, it } from 'vitest';

import { ChessBoard } from './chess-board';
import { ChessFen } from './chess-fen';

describe('ChessBoard', () => {
	describe('canStillMate', () => {
		it.each([
			['a lone king', '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'],
			['a knight against a queen', '4k1n1/8/8/8/8/8/8/3QK3 w - - 0 1'],
			['a bishop against a queen', '4kb2/8/8/8/8/8/8/3QK3 w - - 0 1'],
			['a bishop against a rook', '4kb2/8/8/8/8/8/8/R3K3 w - - 0 1'],
			['a bishop against another on its colour', '4kb2/8/8/8/8/8/8/2B1K3 w - - 0 1'],
		])('is false for %s', (_, fen) => {
			expect(ChessBoard.canStillMate(ChessFen.parse(fen), 'black')).toBe(false);
		});

		it.each([
			['a pawn', '4k3/4p3/8/8/8/8/8/3QK3 w - - 0 1'],
			['a rook', 'r3k3/8/8/8/8/8/8/3QK3 w - - 0 1'],
			['two knights', '1n2k1n1/8/8/8/8/8/8/4K3 w - - 0 1'],
			['a knight against a pawn', '4k1n1/8/8/8/8/8/4P3/4K3 w - - 0 1'],
			['a bishop against a pawn', '4kb2/8/8/8/8/8/4P3/4K3 w - - 0 1'],
			['a bishop against a knight', '4kb2/8/8/8/8/8/8/1N2K3 w - - 0 1'],
			['a bishop against one on the other colour', '4kb2/8/8/8/8/8/8/4KB2 w - - 0 1'],
			['bishops on both colours', '2b1kb2/8/8/8/8/8/8/3QK3 w - - 0 1'],
		])('is true for %s', (_, fen) => {
			expect(ChessBoard.canStillMate(ChessFen.parse(fen), 'black')).toBe(true);
		});
	});
});
