import { describe, expect, it } from 'vitest';

import { MIN_RINGS, RING_COUNT } from '@app/definition/board-ring.constant';
import { ringUniform, ringsOf } from '@app/util/board-ring';

const SIZE = 10;

const SEEDS = Array.from({ length: 60 }, (_unused, index) => index);

const FLOATS = 8;

describe('ringsOf', () => {
	it('draws the same cracks for the same seed, and others for another', () => {
		expect(ringsOf(7, SIZE)).toEqual(ringsOf(7, SIZE));
		expect(ringsOf(7, SIZE)).not.toEqual(ringsOf(8, SIZE));
	});

	it('draws a few of them, never more than the shader takes', () => {
		const counts = SEEDS.map((seed) => ringsOf(seed, SIZE).length);

		expect(Math.min(...counts)).toBe(MIN_RINGS);
		expect(Math.max(...counts)).toBe(RING_COUNT);
	});

	it('keeps them at least half a square wide and inside the slab', () => {
		for (const { x, y, radius } of SEEDS.flatMap((seed) => ringsOf(seed, SIZE))) {
			expect(2 * radius).toBeGreaterThan(0.5);
			expect(Math.min(x, y) - radius).toBeGreaterThan(0);
			expect(Math.max(x, y) + radius).toBeLessThan(SIZE);
		}
	});

	it('leaves some closed and opens the rest by different amounts', () => {
		const reaches = SEEDS.flatMap((seed) => ringsOf(seed, SIZE)).map(({ gapReach }) => gapReach);

		expect(reaches.some((reach) => 0 > reach)).toBe(true);
		expect(new Set(reaches.filter((reach) => 0 <= reach)).size).toBeGreaterThan(SEEDS.length);
	});
});

describe('ringUniform', () => {
	it('leaves the room of the missing cracks at zero, which the shader skips', () => {
		const [ring] = ringsOf(7, SIZE);
		const values = ringUniform(undefined === ring ? [] : [ring]);

		expect(values).toHaveLength(RING_COUNT * FLOATS);
		expect(values[2]).toBeCloseTo(ring?.radius ?? NaN, 5);
		expect([...values.slice(FLOATS)].every((value) => 0 === value)).toBe(true);
	});
});
