import { BOARD_SIZE, ChessSquare, SQUARE_COUNT, Square } from '@chesspecker/chess';

import { BoardMark } from '@app/definition/board-highlight.constant';

export type BoardMarks = ReadonlyMap<number, BoardMark>;

export interface MarkedSquare {
	readonly square: Square;
	readonly isSelected: boolean;
	readonly isLastMove: boolean;
	readonly isAnnounced: boolean;
	readonly isMistake: boolean;
	readonly isChecked?: boolean;
}

export interface PaintRect {
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
}

export interface PaintSize {
	readonly width: number;
	readonly height: number;
	readonly firstRow: number;
}

const MARK_HUE = {
	move: { light: 1, dark: 2 },
	mistake: { light: 3, dark: 4 },
	check: { light: 4, dark: 4 },
} as const satisfies Record<BoardMark, Record<'light' | 'dark', number>>;

export function marksOf(squares: readonly MarkedSquare[]): BoardMarks {
	return new Map(
		squares.flatMap((square) => {
			const mark = markOf(square);

			return undefined === mark ? [] : [[ChessSquare.toIndex(square.square), mark] as const];
		}),
	);
}

export function changedSquares(before: BoardMarks, after: BoardMarks): readonly number[] {
	const marked = new Set([...before.keys(), ...after.keys()]);

	return [...marked].filter((index) => before.get(index) !== after.get(index));
}

export function markUniform(marks: BoardMarks): Int32Array {
	const values = new Int32Array(SQUARE_COUNT);

	for (const [index, mark] of marks) {
		values[index] = MARK_HUE[mark][ChessSquare.isLight(index) ? 'light' : 'dark'];
	}

	return values;
}

export function paintRects(size: PaintSize, squares?: readonly number[]): readonly PaintRect[] {
	return (
		squares?.map((index) => rectOf(index, size)) ?? [
			{ x: 0, y: 0, width: size.width, height: size.height },
		]
	);
}

function markOf(square: MarkedSquare): BoardMark | undefined {
	if (square.isMistake) {
		return 'mistake';
	}

	if (true === square.isChecked && !square.isAnnounced) {
		return 'check';
	}

	return square.isAnnounced || square.isSelected || square.isLastMove ? 'move' : undefined;
}

function rectOf(index: number, { width, height, firstRow }: PaintSize): PaintRect {
	const across = width / BOARD_SIZE;
	const down = height / (BOARD_SIZE - firstRow);
	const file = ChessSquare.fileOf(index);
	const row = ChessSquare.rowOf(index) - firstRow;
	const x = Math.floor(file * across);
	const y = Math.floor(row * down);

	return {
		x,
		y,
		width: Math.ceil((file + 1) * across) - x,
		height: Math.ceil((row + 1) * down) - y,
	};
}
