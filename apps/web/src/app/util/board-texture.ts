import { BOARD_SIZE, ChessSquare, SQUARE_COUNT } from '@chesspecker/chess';

import { BoardMaterial, SquareFinish } from '@app/definition/board-material.constant';

export interface TextureWindow {
	readonly x: number;
	readonly y: number;
	readonly angle: number;
}

interface Draw {
	readonly x: number;
	readonly y: number;
	readonly turn: number;
}

interface BoardPlace {
	readonly x: number;
	readonly y: number;
	readonly angle: number;
}

const BOARD_REACH = BOARD_SIZE / 2;
const SQUARE_REACH = Math.SQRT1_2;

export function seededRandom(seed: number): () => number {
	let state = seed;

	return () => {
		state = (state + 0x6d2b79f5) | 0;

		let mixed = Math.imul(state ^ (state >>> 15), 1 | state);

		mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;

		return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
	};
}

export function textureLayout(
	material: BoardMaterial,
	seed: number,
	isWhole: boolean,
): readonly TextureWindow[] {
	const random = seededRandom(seed);
	const draw = (): Draw => ({ x: random(), y: random(), turn: random() });
	const board = placeBoard(material, draw());

	return Array.from({ length: SQUARE_COUNT }, (_unused, index) => {
		const finish = finishOf(material, index);
		const square = draw();

		return isWhole ? windowOnBoard(board, index) : windowOnSquare(finish, square);
	});
}

export function finishOf(material: BoardMaterial, index: number): SquareFinish {
	return ChessSquare.isLight(index) ? material.light : material.dark;
}

function placeBoard(material: BoardMaterial, draw: Draw): BoardPlace {
	const { size } = material.light.texture;
	const turns = 'random' === material.light.angle ? 4 : 2;

	return {
		x: placeWithin(size, BOARD_REACH, draw.x),
		y: placeWithin(size, BOARD_REACH, draw.y),
		angle: Math.floor(draw.turn * turns) * (360 / turns),
	};
}

function windowOnBoard({ x, y, angle }: BoardPlace, index: number): TextureWindow {
	const across = ChessSquare.fileOf(index) + 0.5 - BOARD_REACH;
	const down = ChessSquare.rowOf(index) + 0.5 - BOARD_REACH;
	const cos = Math.round(Math.cos((angle * Math.PI) / 180));
	const sin = Math.round(Math.sin((angle * Math.PI) / 180));

	return {
		x: x + across * cos + down * sin,
		y: y + down * cos - across * sin,
		angle,
	};
}

function windowOnSquare(finish: SquareFinish, draw: Draw): TextureWindow {
	const { size } = finish.texture;

	return {
		x: placeWithin(size, SQUARE_REACH, draw.x),
		y: placeWithin(size, SQUARE_REACH, draw.y),
		angle: 'random' === finish.angle ? draw.turn * 360 : finish.angle,
	};
}

function placeWithin(size: number, reach: number, share: number): number {
	return reach + share * (size - 2 * reach);
}
