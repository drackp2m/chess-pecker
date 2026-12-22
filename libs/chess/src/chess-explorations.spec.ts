import { describe, expect, it } from 'vitest';

import { ChessExplorations } from './chess-explorations';
import { INITIAL_FEN } from './chess.constant';
import { ChessEvent, ChessExploration } from './chess.type';

const LINE: readonly ChessEvent[] = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5'];

function opened(at: number, events: readonly ChessEvent[] = []): ChessExploration {
	return { at, events };
}

describe('ChessExplorations.repair', () => {
	it('drops every exploration when the starting position is not a legal one', () => {
		expect(ChessExplorations.repair('8/8/8/8/8/8/8/8 w - - 0 1', [], [opened(0)])).toEqual({
			explorations: [],
			dropped: 1,
		});
	});

	it('drops an exploration hanging from outside the record', () => {
		const explorations = [opened(-1), opened(1.5), opened(7)];

		expect(ChessExplorations.repair(INITIAL_FEN, LINE, explorations)).toEqual({
			explorations: [],
			dropped: 3,
		});
	});

	it('drops an exploration hanging from a record that does not replay up to it', () => {
		expect(ChessExplorations.repair(INITIAL_FEN, ['e2e4', 'e2e4'], [opened(2)])).toEqual({
			explorations: [],
			dropped: 1,
		});
	});

	it('drops an exploration whose moves are not legal with any cut of the step it hangs from', () => {
		expect(ChessExplorations.repair(INITIAL_FEN, [...LINE, -2], [opened(7, ['e2e4'])])).toEqual({
			explorations: [],
			dropped: 1,
		});
	});

	it('drops an exploration whose steps leave the line with every cut', () => {
		expect(ChessExplorations.repair(INITIAL_FEN, [...LINE, -2], [opened(7, [3])])).toEqual({
			explorations: [],
			dropped: 1,
		});
	});

	it('keeps the other explorations in order and counts the ones it drops', () => {
		const explorations = [opened(6, ['d2d3']), opened(7, ['e2e4']), opened(7, ['f3g5'])];

		expect(ChessExplorations.repair(INITIAL_FEN, [...LINE, -2], explorations)).toEqual({
			explorations: [opened(6, ['d2d3']), opened(8, ['f3g5'])],
			dropped: 1,
		});
	});

	it('places an exploration opened on an empty record at the start', () => {
		expect(ChessExplorations.repair(INITIAL_FEN, [], [opened(0, ['e2e4'])])).toEqual({
			explorations: [opened(0, ['e2e4'])],
			dropped: 0,
		});
	});

	it('counts each earlier step by its plies, so an exploration opened after a move lands past them', () => {
		const record = ['e2e4', 'e7e5', 'g1f3', -3, 2, 'f1c4'];

		expect(ChessExplorations.repair(INITIAL_FEN, record, [opened(6, ['g8f6'])])).toEqual({
			explorations: [opened(9, ['g8f6'])],
			dropped: 0,
		});
	});

	it('follows the restarts and hints of the main line to where the exploration was opened', () => {
		const record = ['e2e4', 'e7e5', 'g1f3', 0, '?'];

		expect(ChessExplorations.repair(INITIAL_FEN, record, [opened(5, ['e7e5'])])).toEqual({
			explorations: [opened(5, ['e7e5'])],
			dropped: 0,
		});
	});

	it('keeps the whole step when the exploration replays from there, as it reads today', () => {
		expect(ChessExplorations.repair(INITIAL_FEN, [...LINE, -4], [opened(7, ['f1c4'])])).toEqual({
			explorations: [opened(10, ['f1c4'])],
			dropped: 0,
		});
	});

	it('takes a step back one ply at a time until an exploration opened before it grew replays', () => {
		const explorations = [opened(7, ['f3g5']), opened(7, ['g1f3'])];

		expect(ChessExplorations.repair(INITIAL_FEN, [...LINE, -4], explorations)).toEqual({
			explorations: [opened(8, ['f3g5']), opened(10, ['g1f3'])],
			dropped: 0,
		});
	});

	it('takes a step forward one ply at a time until an exploration opened before it grew replays', () => {
		const explorations = [opened(8, ['b8c6']), opened(8, ['f3g5'])];

		expect(ChessExplorations.repair(INITIAL_FEN, [...LINE, -4, 2], explorations)).toEqual({
			explorations: [opened(11, ['b8c6']), opened(12, ['f3g5'])],
			dropped: 0,
		});
	});

	it('never places an exploration past the one opened after it on the same step', () => {
		const explorations = [opened(7), opened(7, ['f3g5'])];

		expect(ChessExplorations.repair(INITIAL_FEN, [...LINE, -4], explorations)).toEqual({
			explorations: [opened(8), opened(8, ['f3g5'])],
			dropped: 0,
		});
	});

	it('leaves an exploration free when the one opened after it on the same step was dropped', () => {
		const explorations = [opened(7), opened(7, ['e2e4'])];

		expect(ChessExplorations.repair(INITIAL_FEN, [...LINE, -4], explorations)).toEqual({
			explorations: [opened(10)],
			dropped: 1,
		});
	});

	it('walks the exploration along the line ahead of where it was opened', () => {
		expect(ChessExplorations.repair(INITIAL_FEN, [...LINE, -2], [opened(7, [2, 'd2d3'])])).toEqual({
			explorations: [opened(8, [2, 'd2d3'])],
			dropped: 0,
		});
	});

	it('skips the hints inside the exploration', () => {
		const events = ['?', 'f3g5'];

		expect(ChessExplorations.repair(INITIAL_FEN, [...LINE, -2], [opened(7, events)])).toEqual({
			explorations: [opened(8, events)],
			dropped: 0,
		});
	});

	it('stops checking at the first restart of the exploration, which lands alike with any cut', () => {
		const events = ['f3g5', 0, 'e2e4'];

		expect(ChessExplorations.repair(INITIAL_FEN, [...LINE, -2], [opened(7, events)])).toEqual({
			explorations: [opened(8, events)],
			dropped: 0,
		});
	});
});
