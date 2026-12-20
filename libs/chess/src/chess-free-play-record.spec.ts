import { describe, expect, it } from 'vitest';

import { ChessFreePlayRecord } from './chess-free-play-record';
import { INITIAL_FEN } from './chess.constant';
import { ChessFreePlayRun, ChessGameEvent } from './chess.type';

const LINE: readonly ChessGameEvent[] = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5'];

function run(at: number, events: readonly ChessGameEvent[] = []): ChessFreePlayRun {
	return { at, events };
}

describe('ChessFreePlayRecord.repair', () => {
	it('drops every run when the starting position is not a legal one', () => {
		expect(ChessFreePlayRecord.repair('8/8/8/8/8/8/8/8 w - - 0 1', [], [run(0)])).toEqual({
			runs: [],
			dropped: 1,
		});
	});

	it('drops a run hanging from outside the record', () => {
		expect(ChessFreePlayRecord.repair(INITIAL_FEN, LINE, [run(-1), run(1.5), run(7)])).toEqual({
			runs: [],
			dropped: 3,
		});
	});

	it('drops a run hanging from a record that does not replay up to it', () => {
		expect(ChessFreePlayRecord.repair(INITIAL_FEN, ['e2e4', 'e2e4'], [run(2)])).toEqual({
			runs: [],
			dropped: 1,
		});
	});

	it('drops a run whose moves are not legal with any cut of the step it hangs from', () => {
		expect(ChessFreePlayRecord.repair(INITIAL_FEN, [...LINE, -2], [run(7, ['e2e4'])])).toEqual({
			runs: [],
			dropped: 1,
		});
	});

	it('drops a run whose steps leave the line with every cut', () => {
		expect(ChessFreePlayRecord.repair(INITIAL_FEN, [...LINE, -2], [run(7, [3])])).toEqual({
			runs: [],
			dropped: 1,
		});
	});

	it('keeps the other runs in order and counts the ones it drops', () => {
		const runs = [run(6, ['d2d3']), run(7, ['e2e4']), run(7, ['f3g5'])];

		expect(ChessFreePlayRecord.repair(INITIAL_FEN, [...LINE, -2], runs)).toEqual({
			runs: [run(6, ['d2d3']), run(8, ['f3g5'])],
			dropped: 1,
		});
	});

	it('places a run opened on an empty record at the start', () => {
		expect(ChessFreePlayRecord.repair(INITIAL_FEN, [], [run(0, ['e2e4'])])).toEqual({
			runs: [run(0, ['e2e4'])],
			dropped: 0,
		});
	});

	it('counts each earlier step by its plies, so a run opened after a move lands past them', () => {
		const record = ['e2e4', 'e7e5', 'g1f3', -3, 2, 'f1c4'];

		expect(ChessFreePlayRecord.repair(INITIAL_FEN, record, [run(6, ['g8f6'])])).toEqual({
			runs: [run(9, ['g8f6'])],
			dropped: 0,
		});
	});

	it('follows the restarts and hints of the main line to where the run was opened', () => {
		const record = ['e2e4', 'e7e5', 'g1f3', 0, '?'];

		expect(ChessFreePlayRecord.repair(INITIAL_FEN, record, [run(5, ['e7e5'])])).toEqual({
			runs: [run(5, ['e7e5'])],
			dropped: 0,
		});
	});

	it('keeps the whole step when the run replays from there, as it reads today', () => {
		expect(ChessFreePlayRecord.repair(INITIAL_FEN, [...LINE, -4], [run(7, ['f1c4'])])).toEqual({
			runs: [run(10, ['f1c4'])],
			dropped: 0,
		});
	});

	it('takes a step back one ply at a time until a run opened before it grew replays', () => {
		const runs = [run(7, ['f3g5']), run(7, ['g1f3'])];

		expect(ChessFreePlayRecord.repair(INITIAL_FEN, [...LINE, -4], runs)).toEqual({
			runs: [run(8, ['f3g5']), run(10, ['g1f3'])],
			dropped: 0,
		});
	});

	it('takes a step forward one ply at a time until a run opened before it grew replays', () => {
		const runs = [run(8, ['b8c6']), run(8, ['f3g5'])];

		expect(ChessFreePlayRecord.repair(INITIAL_FEN, [...LINE, -4, 2], runs)).toEqual({
			runs: [run(11, ['b8c6']), run(12, ['f3g5'])],
			dropped: 0,
		});
	});

	it('never places a run past the one opened after it on the same step', () => {
		const runs = [run(7), run(7, ['f3g5'])];

		expect(ChessFreePlayRecord.repair(INITIAL_FEN, [...LINE, -4], runs)).toEqual({
			runs: [run(8), run(8, ['f3g5'])],
			dropped: 0,
		});
	});

	it('leaves a run free when the one opened after it on the same step was dropped', () => {
		const runs = [run(7), run(7, ['e2e4'])];

		expect(ChessFreePlayRecord.repair(INITIAL_FEN, [...LINE, -4], runs)).toEqual({
			runs: [run(10)],
			dropped: 1,
		});
	});

	it('walks the run along the line ahead of where it was opened', () => {
		expect(ChessFreePlayRecord.repair(INITIAL_FEN, [...LINE, -2], [run(7, [2, 'd2d3'])])).toEqual({
			runs: [run(8, [2, 'd2d3'])],
			dropped: 0,
		});
	});

	it('skips the hints inside the run', () => {
		const events = ['?', 'f3g5'];

		expect(ChessFreePlayRecord.repair(INITIAL_FEN, [...LINE, -2], [run(7, events)])).toEqual({
			runs: [run(8, events)],
			dropped: 0,
		});
	});

	it('stops checking at the first restart of the run, which lands alike with any cut', () => {
		const events = ['f3g5', 0, 'e2e4'];

		expect(ChessFreePlayRecord.repair(INITIAL_FEN, [...LINE, -2], [run(7, events)])).toEqual({
			runs: [run(8, events)],
			dropped: 0,
		});
	});
});
