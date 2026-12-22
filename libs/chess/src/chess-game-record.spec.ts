import { describe, expect, it } from 'vitest';

import { ChessFen } from './chess-fen';
import { ChessGameRecord } from './chess-game-record';
import { ChessNotation } from './chess-notation';
import { INITIAL_FEN } from './chess.constant';
import { ChessGameLine, ChessGameReplay, ChessMove } from './chess.type';

const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';

const AFTER_NF3 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';

function requireLine(replay: ChessGameReplay): ChessGameLine {
	if ('line' !== replay.kind) {
		throw new Error(`expected a line, got ${JSON.stringify(replay)}`);
	}

	return replay;
}

function longMoves(replay: ChessGameReplay): string[] {
	return requireLine(replay).moves.map((move) => ChessNotation.describeLong(move));
}

function moveOf(notation: string, fen = INITIAL_FEN): ChessMove {
	const move = ChessNotation.parse(ChessFen.parse(fen), notation);

	if (undefined === move) {
		throw new Error(`${notation} is not legal`);
	}

	return move;
}

describe('ChessGameRecord.walk', () => {
	it('writes a step after a move', () => {
		expect(ChessGameRecord.walk(['e2e4'], -1)).toEqual(['e2e4', -1]);
	});

	it('adds a step to the one before it when both go the same way', () => {
		expect(ChessGameRecord.walk(['e2e4', 'e7e5', -1], -1)).toEqual(['e2e4', 'e7e5', -2]);
	});

	it('starts another step when the way changes', () => {
		expect(ChessGameRecord.walk(['e2e4', 'e7e5', -2], 1)).toEqual(['e2e4', 'e7e5', -2, 1]);
	});

	it('writes nothing for a step that goes nowhere', () => {
		expect(ChessGameRecord.walk(['e2e4', -1], 0)).toEqual(['e2e4', -1]);
	});
});

describe('ChessGameRecord.append', () => {
	it('writes the move alone when it is played where the line stands', () => {
		expect(ChessGameRecord.append(['e2e4'], 0, moveOf('e7e5', AFTER_E4))).toEqual(['e2e4', 'e7e5']);
	});

	it('walks to where the move is played before writing it', () => {
		expect(ChessGameRecord.append(['e2e4', 'e7e5'], -2, moveOf('d2d4'))).toEqual([
			'e2e4',
			'e7e5',
			-2,
			'd2d4',
		]);
	});

	it('adds that walk to the step written before it', () => {
		expect(
			ChessGameRecord.append(['e2e4', 'e7e5', 'g1f3', -2, 1], 1, moveOf('b8c6', AFTER_NF3)),
		).toEqual(['e2e4', 'e7e5', 'g1f3', -2, 2, 'b8c6']);
	});
});

describe('ChessGameRecord.replay', () => {
	it('refuses a starting position that is not a legal one', () => {
		expect(ChessGameRecord.replay('8/8/8/8/8/8/8/8 w - - 0 1', [])).toEqual({
			kind: 'failure',
			reason: 'invalid-fen',
			at: -1,
		});
	});

	it('refuses a move that is not legal where it is played', () => {
		expect(ChessGameRecord.replay(INITIAL_FEN, ['e2e4', 'e2e4'])).toEqual({
			kind: 'failure',
			reason: 'illegal-move',
			at: 1,
		});
	});

	it('refuses a move written in anything but UCI', () => {
		expect(ChessGameRecord.replay(INITIAL_FEN, ['e4'])).toEqual({
			kind: 'failure',
			reason: 'illegal-move',
			at: 0,
		});
	});

	it('refuses a step back past the start of the line', () => {
		expect(ChessGameRecord.replay(INITIAL_FEN, ['e2e4', -2])).toEqual({
			kind: 'failure',
			reason: 'invalid-step',
			at: 1,
		});
	});

	it('refuses a step forward past the end of the line', () => {
		expect(ChessGameRecord.replay(INITIAL_FEN, ['e2e4', 'e7e5', -2, 3])).toEqual({
			kind: 'failure',
			reason: 'invalid-step',
			at: 3,
		});
	});

	it('refuses a step of no plies', () => {
		expect(ChessGameRecord.replay(INITIAL_FEN, ['e2e4', 0])).toEqual({
			kind: 'failure',
			reason: 'invalid-step',
			at: 1,
		});
	});

	it('refuses a step that is not a whole number of plies', () => {
		expect(ChessGameRecord.replay(INITIAL_FEN, ['e2e4', 'e7e5', -1.5])).toEqual({
			kind: 'failure',
			reason: 'invalid-step',
			at: 2,
		});
	});

	it('plays the moves one after the other from the starting position', () => {
		const replay = ChessGameRecord.replay(INITIAL_FEN, ['e2e4', 'e7e5', 'g1f3']);

		expect(longMoves(replay)).toEqual(['e2e4', 'e7e5', 'g1f3']);
		expect(requireLine(replay).moves.map((move) => move.san)).toEqual(['e4', 'e5', 'Nf3']);
		expect(requireLine(replay).positions).toHaveLength(4);
		expect(requireLine(replay).cursor).toBe(3);
	});

	it('walks the line both ways without cutting it, leaving the cursor where it stops', () => {
		const replay = ChessGameRecord.replay(INITIAL_FEN, ['e2e4', 'e7e5', 'g1f3', -3, 2]);

		expect(longMoves(replay)).toEqual(['e2e4', 'e7e5', 'g1f3']);
		expect(requireLine(replay).positions).toHaveLength(4);
		expect(requireLine(replay).cursor).toBe(2);
	});

	it('plays a move where the steps left the cursor, cutting what came after it', () => {
		const replay = ChessGameRecord.replay(INITIAL_FEN, ['e2e4', 'e7e5', 'g1f3', -3, 2, 'f1c4']);

		expect(longMoves(replay)).toEqual(['e2e4', 'e7e5', 'f1c4']);
		expect(requireLine(replay).cursor).toBe(3);
	});

	it('cuts the line where a take-back lands and goes on from there', () => {
		const replay = ChessGameRecord.replay(INITIAL_FEN, ['e2e4', 'e7e5', 'g1f3', -1, 'f1c4']);

		expect(longMoves(replay)).toEqual(['e2e4', 'e7e5', 'f1c4']);
		expect(requireLine(replay).positions).toHaveLength(4);
	});

	it('cuts the line again at every take-back, without keeping what each one left behind', () => {
		const replay = ChessGameRecord.replay(INITIAL_FEN, [
			'e2e4',
			'e7e5',
			'g1f3',
			'b8c6',
			-2,
			'f1c4',
			'g8f6',
			-1,
			'b8c6',
		]);

		expect(longMoves(replay)).toEqual(['e2e4', 'e7e5', 'f1c4', 'b8c6']);
		expect(requireLine(replay).positions).toHaveLength(5);
	});

	it('takes the whole line back when the take-back reaches the start', () => {
		const replay = ChessGameRecord.replay(INITIAL_FEN, ['e2e4', 'e7e5', -2, 'd2d4']);

		expect(longMoves(replay)).toEqual(['d2d4']);
	});
});

describe('ChessGameRecord.units', () => {
	it('counts nothing in an empty record', () => {
		expect(ChessGameRecord.units([])).toBe(0);
	});

	it('counts a step of several plies as that many and every other event as one', () => {
		expect(ChessGameRecord.units(['e2e4', 'e7e5', -2, 1, 'd2d4', 0, '?'])).toBe(8);
	});
});

describe('ChessGameRecord.plies', () => {
	it('counts nothing in an empty record', () => {
		expect(ChessGameRecord.plies([])).toBe(0);
	});

	it('keeps the whole line when the record only steps along it', () => {
		expect(ChessGameRecord.plies(['e2e4', 'e7e5', 'g1f3', -3, 1])).toBe(3);
	});

	it('leaves out the moves a variation took the place of', () => {
		expect(ChessGameRecord.plies(['e2e4', 'e7e5', 'g1f3', -2, 'c7c5'])).toBe(2);
	});
});

describe('ChessGameRecord.cut', () => {
	it('keeps nothing for no units', () => {
		expect(ChessGameRecord.cut(['e2e4', 'e7e5'], 0)).toEqual([]);
	});

	it('keeps whole events while they fit in the count', () => {
		expect(ChessGameRecord.cut(['e2e4', 'e7e5', -2, 'd2d4'], 4)).toEqual(['e2e4', 'e7e5', -2]);
	});

	it('stops halfway through a step back, keeping the plies the count reaches', () => {
		expect(ChessGameRecord.cut(['e2e4', 'e7e5', 'g1f3', -3, 'd2d4'], 5)).toEqual([
			'e2e4',
			'e7e5',
			'g1f3',
			-2,
		]);
	});

	it('stops halfway through a step forward, keeping the plies the count reaches', () => {
		expect(ChessGameRecord.cut(['e2e4', 'e7e5', -2, 2], 5)).toEqual(['e2e4', 'e7e5', -2, 1]);
	});

	it('keeps the whole record when the count goes past its end', () => {
		expect(ChessGameRecord.cut(['e2e4', -1], 5)).toEqual(['e2e4', -1]);
	});

	it('reaches the board a step went through on its way, even after later steps added to it', () => {
		const record = ['e2e4', 'e7e5', 'g1f3', 'b8c6', -4];
		const replay = ChessGameRecord.replay(INITIAL_FEN, ChessGameRecord.cut(record, 6));

		expect(requireLine(replay).cursor).toBe(2);
		expect(longMoves(replay)).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6']);
	});
});

describe('ChessGameRecord.status', () => {
	it('reads the end of the line as the rules see it', () => {
		const replay = ChessGameRecord.replay(INITIAL_FEN, ['f2f3', 'e7e5', 'g2g4', 'd8h4']);

		expect(ChessGameRecord.status(requireLine(replay))).toBe('checkmate');
	});

	it('reads a line that goes on as one still being played', () => {
		const replay = ChessGameRecord.replay(INITIAL_FEN, ['e2e4']);

		expect(ChessGameRecord.status(requireLine(replay))).toBe('playing');
	});
});
