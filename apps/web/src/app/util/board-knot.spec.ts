import { describe, expect, it } from 'vitest';

import { KNOT_COUNT } from '@app/definition/board-knot.constant';
import { knotUniform, knotsOf } from '@app/util/board-knot';

const SIZE = 10;

const SEEDS = Array.from({ length: 40 }, (_unused, index) => index);

describe('knotsOf', () => {
	it('places the same knots for the same seed', () => {
		expect(knotsOf(7, SIZE)).toEqual(knotsOf(7, SIZE));
	});

	it('places other knots for another seed', () => {
		expect(knotsOf(7, SIZE)).not.toEqual(knotsOf(8, SIZE));
	});

	it('keeps every knot inside the slab', () => {
		for (const { x, y, height } of SEEDS.flatMap((seed) => knotsOf(seed, SIZE))) {
			expect(Math.min(x, y) - height).toBeGreaterThan(0);
			expect(Math.max(x, y) + height).toBeLessThan(SIZE);
		}
	});
});

describe('knotUniform', () => {
	it('hands the shader four numbers for each knot', () => {
		const [first] = knotsOf(7, SIZE);
		const values = knotUniform(knotsOf(7, SIZE));

		expect(values).toHaveLength(KNOT_COUNT * 4);
		expect(values[0]).toBeCloseTo(first?.x ?? NaN, 5);
	});
});
