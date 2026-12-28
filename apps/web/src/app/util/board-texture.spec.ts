import { ChessSquare, SQUARE_COUNT, Square } from '@chesspecker/chess';
import { describe, expect, it } from 'vitest';

import { BoardMaterial, BoardTexture } from '@app/definition/board-material.constant';
import { TextureWindow, finishOf, seededRandom, textureLayout } from '@app/util/board-texture';

const SIZE = 10;

const TEXTURE: BoardTexture = { name: 'marble', src: '/texture/test.webp', size: SIZE };

const MATERIAL: BoardMaterial = {
	blend: 'multiply',
	light: { texture: TEXTURE, angle: 'random', strength: 1, tint: 1 },
	dark: { texture: TEXTURE, angle: 90, strength: 0.5, tint: 1 },
};

const GRAINED: BoardMaterial = {
	...MATERIAL,
	light: { texture: TEXTURE, angle: 90, strength: 1, tint: 1 },
};

const SEEDS = Array.from({ length: 40 }, (_unused, index) => index);

function anglesOf(layout: readonly TextureWindow[]): readonly number[] {
	return [...new Set(layout.map(({ angle }) => angle))];
}

function drawnOffset(from: TextureWindow, to: TextureWindow): { x: number; y: number } {
	const turn = (from.angle * Math.PI) / 180;
	const across = to.x - from.x;
	const down = to.y - from.y;

	return {
		x: across * Math.cos(turn) - down * Math.sin(turn),
		y: across * Math.sin(turn) + down * Math.cos(turn),
	};
}

function windowAt(layout: readonly TextureWindow[], square: Square): TextureWindow {
	const found = layout[ChessSquare.toIndex(square)];

	if (undefined === found) {
		throw new Error(`No window for ${square}`);
	}

	return found;
}

describe('seededRandom', () => {
	it('repeats the same numbers for the same seed', () => {
		const first = seededRandom(7);
		const second = seededRandom(7);

		expect([first(), first(), first()]).toEqual([second(), second(), second()]);
	});

	it('stays between zero and one', () => {
		const random = seededRandom(7);
		const drawn = Array.from({ length: 200 }, () => random());

		expect(drawn.every((value) => 0 <= value && 1 > value)).toBe(true);
	});
});

describe('textureLayout', () => {
	it('gives every square a window', () => {
		expect(textureLayout(MATERIAL, 1, false)).toHaveLength(SQUARE_COUNT);
		expect(textureLayout(MATERIAL, 1, true)).toHaveLength(SQUARE_COUNT);
	});

	it('lays the board out the same way for the same seed', () => {
		expect(textureLayout(MATERIAL, 1, false)).toEqual(textureLayout(MATERIAL, 1, false));
		expect(textureLayout(MATERIAL, 1, true)).toEqual(textureLayout(MATERIAL, 1, true));
	});

	it('lays the board out another way for another seed', () => {
		expect(textureLayout(MATERIAL, 1, false)).not.toEqual(textureLayout(MATERIAL, 2, false));
		expect(textureLayout(MATERIAL, 1, true)).not.toEqual(textureLayout(MATERIAL, 2, true));
	});

	it('carries a whole pattern on from each square to the next, whatever its colour', () => {
		for (const seed of SEEDS) {
			const layout = textureLayout(MATERIAL, seed, true);
			const from = windowAt(layout, 'a8');
			const beside = drawnOffset(from, windowAt(layout, 'b8'));
			const below = drawnOffset(from, windowAt(layout, 'a7'));

			expect(beside.x).toBeCloseTo(1);
			expect(beside.y).toBeCloseTo(0);
			expect(below.x).toBeCloseTo(0);
			expect(below.y).toBeCloseTo(1);
		}
	});

	it('turns a whole pattern as one piece, by quarters', () => {
		const angles = SEEDS.map((seed) => anglesOf(textureLayout(MATERIAL, seed, true)));

		expect(angles.every((found) => 1 === found.length)).toBe(true);
		expect([...new Set(angles.flat())].sort((a, b) => a - b)).toEqual([0, 90, 180, 270]);
	});

	it('only turns a whole pattern upside down when the material has a direction', () => {
		const angles = SEEDS.flatMap((seed) => anglesOf(textureLayout(GRAINED, seed, true)));

		expect([...new Set(angles)].sort((a, b) => a - b)).toEqual([0, 180]);
	});

	it('keeps a whole pattern inside the texture', () => {
		const centres = SEEDS.flatMap((seed) => textureLayout(MATERIAL, seed, true)).flatMap(
			({ x, y }) => [x, y],
		);

		expect(Math.min(...centres)).toBeGreaterThanOrEqual(0.5);
		expect(Math.max(...centres)).toBeLessThanOrEqual(SIZE - 0.5);
	});

	it('keeps a loose square inside the texture however it is turned', () => {
		const centres = textureLayout(MATERIAL, 3, false).flatMap(({ x, y }) => [x, y]);

		expect(Math.min(...centres)).toBeGreaterThanOrEqual(Math.SQRT1_2);
		expect(Math.max(...centres)).toBeLessThanOrEqual(SIZE - Math.SQRT1_2);
	});

	it('turns at random only the loose squares whose finish asks for it', () => {
		const layout = textureLayout(MATERIAL, 1, false);

		expect(windowAt(layout, 'h1').angle).not.toBe(windowAt(layout, 'a8').angle);
		expect(windowAt(layout, 'a1').angle).toBe(90);
		expect(windowAt(layout, 'h8').angle).toBe(90);
	});
});

describe('finishOf', () => {
	it('gives each square the finish of its colour', () => {
		expect(finishOf(MATERIAL, ChessSquare.toIndex('a8'))).toBe(MATERIAL.light);
		expect(finishOf(MATERIAL, ChessSquare.toIndex('a1'))).toBe(MATERIAL.dark);
	});
});
