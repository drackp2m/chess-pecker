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
	const board = draw();

	return Array.from({ length: SQUARE_COUNT }, (_unused, index) => {
		const finish = finishOf(material, index);
		const square = draw();

		return isWhole
			? windowOnBoard(finish.texture.size, index, board)
			: windowOnSquare(finish, square);
	});
}

export function finishOf(material: BoardMaterial, index: number): SquareFinish {
	return ChessSquare.isLight(index) ? material.light : material.dark;
}

function windowOnBoard(size: number, index: number, draw: Draw): TextureWindow {
	return {
		x: placeWithin(size, BOARD_REACH, draw.x) + ChessSquare.fileOf(index) + 0.5 - BOARD_REACH,
		y: placeWithin(size, BOARD_REACH, draw.y) + ChessSquare.rowOf(index) + 0.5 - BOARD_REACH,
		angle: 0,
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
