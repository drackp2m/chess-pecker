import { describe, expect, it } from 'vitest';

import { tintUniform } from '@app/util/board-tint';

const NEUTRAL = [1, 1, 1];

describe('tintUniform', () => {
	it('tints nothing when the colour cannot be read', () => {
		expect([...tintUniform('', 1)]).toEqual(NEUTRAL);
	});

	it('tints nothing when the squares are grey or black', () => {
		for (const color of ['rgb(78, 78, 78)', 'rgb(0, 0, 0)']) {
			for (const part of tintUniform(color, 1)) {
				expect(part).toBeCloseTo(1);
			}
		}
	});

	it('raises the strongest channel of the colour and lowers the others', () => {
		const [red = 0, green = 0, blue = 0] = tintUniform('rgb(115, 149, 82)', 1);

		expect(green).toBeGreaterThan(1);
		expect(red).toBeLessThan(1);
		expect(blue).toBeLessThan(red);
	});

	it('tints more the higher the amount', () => {
		const [soft = 0] = tintUniform('rgb(242, 187, 192)', 1);
		const [strong = 0] = tintUniform('rgb(242, 187, 192)', 2);

		expect(strong).toBeGreaterThan(soft);
	});

	it('tints nothing with an amount of zero', () => {
		expect([...tintUniform('rgb(115, 149, 82)', 0)]).toEqual(NEUTRAL);
	});
});
