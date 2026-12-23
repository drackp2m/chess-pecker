import { describe, expect, it } from 'vitest';

import { ChessFen } from './chess-fen';
import { ChessNotation } from './chess-notation';
import { ChessRecord } from './chess-record';
import { INITIAL_FEN } from './chess.constant';
import { ChessMove, ChessReplay, ChessReplayResult } from './chess.type';

const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';

const AFTER_NF3 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';

function requireReplay(replay: ChessReplayResult): ChessReplay {
	if ('replay' !== replay.kind) {
		throw new Error(`expected a replay, got ${JSON.stringify(replay)}`);
	}

	return replay;
}

function longMoves(replay: ChessReplayResult): string[] {
	return requireReplay(replay).moves.map((move) => ChessNotation.describeLong(move));
}

function moveOf(notation: string, fen = INITIAL_FEN): ChessMove {
	const move = ChessNotation.parse(ChessFen.parse(fen), notation);

	if (undefined === move) {
		throw new Error(`${notation} is not legal`);
	}

	return move;
}

describe('ChessRecord.walk', () => {
	it('writes a step after a move', () => {
		expect(ChessRecord.walk(['e2e4'], -1)).toEqual(['e2e4', -1]);
	});

	it('adds a step to the one before it when both go the same way', () => {
		expect(ChessRecord.walk(['e2e4', 'e7e5', -1], -1)).toEqual(['e2e4', 'e7e5', -2]);
	});

	it('starts another step when the way changes', () => {
		expect(ChessRecord.walk(['e2e4', 'e7e5', -2], 1)).toEqual(['e2e4', 'e7e5', -2, 1]);
	});

	it('writes nothing for a step that goes nowhere', () => {
		expect(ChessRecord.walk(['e2e4', -1], 0)).toEqual(['e2e4', -1]);
	});
});

describe('ChessRecord.append', () => {
	it('writes the move alone when it is played where the line stands', () => {
		expect(ChessRecord.append(['e2e4'], 0, moveOf('e7e5', AFTER_E4))).toEqual(['e2e4', 'e7e5']);
	});

	it('walks to where the move is played before writing it', () => {
		expect(ChessRecord.append(['e2e4', 'e7e5'], -2, moveOf('d2d4'))).toEqual([
			'e2e4',
			'e7e5',
			-2,
			'd2d4',
		]);
	});

	it('adds that walk to the step written before it', () => {
		expect(
			ChessRecord.append(['e2e4', 'e7e5', 'g1f3', -2, 1], 1, moveOf('b8c6', AFTER_NF3)),
		).toEqual(['e2e4', 'e7e5', 'g1f3', -2, 2, 'b8c6']);
	});
});

describe('ChessRecord.replay', () => {
	it('refuses a starting position that is not a legal one', () => {
		expect(ChessRecord.replay('8/8/8/8/8/8/8/8 w - - 0 1', [])).toEqual({
			kind: 'failure',
			reason: 'invalid-fen',
			index: -1,
		});
	});

	it('refuses a move that is not legal where it is played', () => {
		expect(ChessRecord.replay(INITIAL_FEN, ['e2e4', 'e2e4'])).toEqual({
			kind: 'failure',
			reason: 'illegal-move',
			index: 1,
		});
	});

	it('refuses a move written in anything but UCI', () => {
		expect(ChessRecord.replay(INITIAL_FEN, ['e4'])).toEqual({
			kind: 'failure',
			reason: 'illegal-move',
			index: 0,
		});
	});

	it('refuses a step back past the start of the line', () => {
		expect(ChessRecord.replay(INITIAL_FEN, ['e2e4', -2])).toEqual({
			kind: 'failure',
			reason: 'invalid-step',
			index: 1,
		});
	});

	it('refuses a step forward past the end of the line', () => {
		expect(ChessRecord.replay(INITIAL_FEN, ['e2e4', 'e7e5', -2, 3])).toEqual({
			kind: 'failure',
			reason: 'invalid-step',
			index: 3,
		});
	});

	it('refuses a step of no plies', () => {
		expect(ChessRecord.replay(INITIAL_FEN, ['e2e4', 0])).toEqual({
			kind: 'failure',
			reason: 'invalid-step',
			index: 1,
		});
	});

	it('refuses a step that is not a whole number of plies', () => {
		expect(ChessRecord.replay(INITIAL_FEN, ['e2e4', 'e7e5', -1.5])).toEqual({
			kind: 'failure',
			reason: 'invalid-step',
			index: 2,
		});
	});

	it('plays the moves one after the other from the starting position', () => {
		const replay = ChessRecord.replay(INITIAL_FEN, ['e2e4', 'e7e5', 'g1f3']);

		expect(longMoves(replay)).toEqual(['e2e4', 'e7e5', 'g1f3']);
		expect(requireReplay(replay).moves.map((move) => move.san)).toEqual(['e4', 'e5', 'Nf3']);
		expect(requireReplay(replay).positions).toHaveLength(4);
		expect(requireReplay(replay).cursor).toBe(3);
	});

	it('walks the line both ways without cutting it, leaving the cursor where it stops', () => {
		const replay = ChessRecord.replay(INITIAL_FEN, ['e2e4', 'e7e5', 'g1f3', -3, 2]);

		expect(longMoves(replay)).toEqual(['e2e4', 'e7e5', 'g1f3']);
		expect(requireReplay(replay).positions).toHaveLength(4);
		expect(requireReplay(replay).cursor).toBe(2);
	});

	it('plays a move where the steps left the cursor, cutting what came after it', () => {
		const replay = ChessRecord.replay(INITIAL_FEN, ['e2e4', 'e7e5', 'g1f3', -3, 2, 'f1c4']);

		expect(longMoves(replay)).toEqual(['e2e4', 'e7e5', 'f1c4']);
		expect(requireReplay(replay).cursor).toBe(3);
	});

	it('cuts the line where a take-back lands and goes on from there', () => {
		const replay = ChessRecord.replay(INITIAL_FEN, ['e2e4', 'e7e5', 'g1f3', -1, 'f1c4']);

		expect(longMoves(replay)).toEqual(['e2e4', 'e7e5', 'f1c4']);
		expect(requireReplay(replay).positions).toHaveLength(4);
	});

	it('cuts the line again at every take-back, without keeping what each one left behind', () => {
		const replay = ChessRecord.replay(INITIAL_FEN, [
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
		expect(requireReplay(replay).positions).toHaveLength(5);
	});

	it('takes the whole line back when the take-back reaches the start', () => {
		const replay = ChessRecord.replay(INITIAL_FEN, ['e2e4', 'e7e5', -2, 'd2d4']);

		expect(longMoves(replay)).toEqual(['d2d4']);
	});
});

describe('ChessRecord.endAt', () => {
	it('counts nothing in an empty record', () => {
		expect(ChessRecord.endAt([])).toBe(0);
	});

	it('counts a step of several plies as that many and every other event as one', () => {
		expect(ChessRecord.endAt(['e2e4', 'e7e5', -2, 1, 'd2d4', 0, '?'])).toBe(8);
	});
});

describe('ChessRecord.plies', () => {
	it('counts nothing in an empty record', () => {
		expect(ChessRecord.plies([])).toBe(0);
	});

	it('keeps the whole line when the record only steps along it', () => {
		expect(ChessRecord.plies(['e2e4', 'e7e5', 'g1f3', -3, 1])).toBe(3);
	});

	it('leaves out the moves a variation took the place of', () => {
		expect(ChessRecord.plies(['e2e4', 'e7e5', 'g1f3', -2, 'c7c5'])).toBe(2);
	});
});

describe('ChessRecord.cut', () => {
	it('keeps nothing up to the start', () => {
		expect(ChessRecord.cut(['e2e4', 'e7e5'], 0)).toEqual([]);
	});

	it('keeps whole events while they fit in the count', () => {
		expect(ChessRecord.cut(['e2e4', 'e7e5', -2, 'd2d4'], 4)).toEqual(['e2e4', 'e7e5', -2]);
	});

	it('stops halfway through a step back, keeping the plies the count reaches', () => {
		expect(ChessRecord.cut(['e2e4', 'e7e5', 'g1f3', -3, 'd2d4'], 5)).toEqual([
			'e2e4',
			'e7e5',
			'g1f3',
			-2,
		]);
	});

	it('stops halfway through a step forward, keeping the plies the count reaches', () => {
		expect(ChessRecord.cut(['e2e4', 'e7e5', -2, 2], 5)).toEqual(['e2e4', 'e7e5', -2, 1]);
	});

	it('keeps the whole record when the count goes past its end', () => {
		expect(ChessRecord.cut(['e2e4', -1], 5)).toEqual(['e2e4', -1]);
	});

	it('reaches the board a step went through on its way, even after later steps added to it', () => {
		const record = ['e2e4', 'e7e5', 'g1f3', 'b8c6', -4];
		const replay = ChessRecord.replay(INITIAL_FEN, ChessRecord.cut(record, 6));

		expect(requireReplay(replay).cursor).toBe(2);
		expect(longMoves(replay)).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6']);
	});
});

describe('ChessRecord.locate', () => {
	it('places a line that shares nothing with the record at its start', () => {
		expect(ChessRecord.locate(['e2e4', 'e7e5'], ['d2d4'])).toEqual({ at: 0, moves: ['d2d4'] });
	});

	it('places the start of the game before the first move', () => {
		expect(ChessRecord.locate(['e2e4', 'e7e5'], [])).toEqual({ at: 0, moves: [] });
	});

	it('places the end of the line at the end of the record', () => {
		expect(ChessRecord.locate(['e2e4', 'e7e5'], ['e2e4', 'e7e5'])).toEqual({ at: 2, moves: [] });
	});

	it('places a board looked back at where the move that made it was played', () => {
		expect(ChessRecord.locate(['e2e4', 'e7e5', 'g1f3'], ['e2e4'])).toEqual({ at: 1, moves: [] });
	});

	it('takes the last time the record stood on that board, also halfway through a step', () => {
		expect(ChessRecord.locate(['e2e4', 'e7e5', 'g1f3', -3], ['e2e4'])).toEqual({
			at: 5,
			moves: [],
		});
	});

	it('leaves apart the moves that were never played from there', () => {
		expect(ChessRecord.locate(['e2e4', 'e7e5'], ['e2e4', 'c7c5', 'g1f3'])).toEqual({
			at: 1,
			moves: ['c7c5', 'g1f3'],
		});
	});

	it('finds the moves of a variation that was taken back', () => {
		const record = ['e2e4', 'e7e5', -1, 'c7c5'];

		expect(ChessRecord.locate(record, ['e2e4', 'e7e5', 'g1f3'])).toEqual({
			at: 2,
			moves: ['g1f3'],
		});
	});

	it('leads back to the board of the line when it is cut and played on', () => {
		const record = ['e2e4', 'e7e5', 'g1f3', -2, 'c7c5', 'b1c3', -3, 1];
		const { at, moves } = ChessRecord.locate(record, ['e2e4', 'c7c5', 'd2d4']);
		const replay = requireReplay(
			ChessRecord.replay(INITIAL_FEN, [...ChessRecord.cut(record, at), ...moves]),
		);

		expect(replay.moves.slice(0, replay.cursor).map((move) => move.san)).toEqual([
			'e4',
			'c5',
			'd4',
		]);
	});
});

describe('ChessRecord.status', () => {
	it('reads the end of the line as the rules see it', () => {
		const replay = ChessRecord.replay(INITIAL_FEN, ['f2f3', 'e7e5', 'g2g4', 'd8h4']);

		expect(ChessRecord.status(requireReplay(replay))).toBe('checkmate');
	});

	it('reads a line that goes on as one still being played', () => {
		const replay = ChessRecord.replay(INITIAL_FEN, ['e2e4']);

		expect(ChessRecord.status(requireReplay(replay))).toBe('playing');
	});
});
