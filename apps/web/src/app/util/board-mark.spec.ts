import { Square } from '@chesspecker/chess';
import { describe, expect, it } from 'vitest';

import {
	MarkedSquare,
	changedSquares,
	markUniform,
	marksOf,
	paintRects,
} from '@app/util/board-mark';

function squareAt(square: Square, states: Partial<MarkedSquare> = {}): MarkedSquare {
	return {
		square,
		isSelected: false,
		isLastMove: false,
		isAnnounced: false,
		isMistake: false,
		...states,
	};
}

describe('marksOf', () => {
	it('leaves the plain squares out and finds the others whichever way the board is turned', () => {
		const squares = [squareAt('h1', { isSelected: true }), squareAt('d4'), squareAt('a8')];

		expect([...marksOf(squares)]).toEqual([[63, 'move']]);
	});

	it('ranks the marks of a square the way the styles do', () => {
		const isLastMove = true;
		const isChecked = true;
		const isAnnounced = true;

		expect(marksOf([squareAt('a8', { isLastMove, isChecked })]).get(0)).toBe('check');
		expect(marksOf([squareAt('a8', { isChecked, isAnnounced })]).get(0)).toBe('move');
		expect(marksOf([squareAt('a8', { isChecked, isMistake: true })]).get(0)).toBe('mistake');
	});
});

describe('changedSquares', () => {
	it('names the squares marked, unmarked or marked another way', () => {
		const before = new Map([
			[1, 'move'],
			[2, 'move'],
			[3, 'move'],
		] as const);

		const after = new Map([
			[2, 'move'],
			[3, 'mistake'],
			[4, 'check'],
		] as const);

		expect(changedSquares(before, after)).toEqual([1, 3, 4]);
	});
});

describe('markUniform', () => {
	it('points each square at the hue of its mark, and every check at the dark mistake', () => {
		const values = markUniform(
			new Map([
				[0, 'move'],
				[1, 'move'],
				[2, 'mistake'],
				[3, 'mistake'],
				[4, 'check'],
				[5, 'check'],
			] as const),
		);

		expect(values).toHaveLength(64);
		expect([...values.slice(0, 7)]).toEqual([1, 2, 3, 4, 4, 4, 0]);
	});
});

describe('paintRects', () => {
	it('covers the whole board when no square is named', () => {
		expect(paintRects({ width: 800, height: 800, firstRow: 0 })).toEqual([
			{ x: 0, y: 0, width: 800, height: 800 },
		]);
	});

	it('covers each square by whole pixels', () => {
		expect(paintRects({ width: 804, height: 804, firstRow: 0 }, [9])).toEqual([
			{ x: 100, y: 100, width: 101, height: 101 },
		]);
	});

	it('counts the rows from the first one drawn', () => {
		expect(paintRects({ width: 800, height: 100, firstRow: 7 }, [57])).toEqual([
			{ x: 100, y: 0, width: 100, height: 100 },
		]);
	});
});
