import { describe, expect, it } from 'vitest';

import { deepHueUniform, hueUniform, hueUniforms, tintUniform } from '@app/util/board-tint';

describe('hueUniform', () => {
	it('is neutral when the colour cannot be read', () => {
		expect([...hueUniform('')]).toEqual([1, 1, 1]);
	});

	it('is neutral when the squares are grey or black', () => {
		for (const color of ['rgb(78, 78, 78)', 'rgb(0, 0, 0)']) {
			for (const part of hueUniform(color)) {
				expect(part).toBeCloseTo(1);
			}
		}
	});

	it('raises the strongest channel of the colour and lowers the others', () => {
		const [red = 0, green = 0, blue = 0] = hueUniform('rgb(115, 149, 82)');

		expect(green).toBeGreaterThan(1);
		expect(red).toBeLessThan(1);
		expect(blue).toBeLessThan(red);
	});
});

describe('deepHueUniform', () => {
	it('never raises a channel, so the shadows of a strong colour are not cut off', () => {
		const [red = 0, green = 0, blue = 0] = deepHueUniform('rgb(222, 42, 42)');

		expect(red).toBe(1);
		expect(green).toBeLessThan(1);
		expect(blue).toBeLessThan(1);
	});

	it('is neutral when the colour cannot be read', () => {
		expect([...deepHueUniform('')]).toEqual([1, 1, 1]);
	});
});

describe('hueUniforms', () => {
	it('lines the hues up in the order of the colours, with the deep ones for the marks', () => {
		const green = 'rgb(115, 149, 82)';
		const red = 'rgb(222, 42, 42)';

		expect([...hueUniforms([green, red, ''])]).toEqual([
			...hueUniform(green),
			...deepHueUniform(red),
			1,
			1,
			1,
		]);
	});
});

describe('tintUniform', () => {
	it('hands the amounts over in the order the shader reads them', () => {
		expect([...tintUniform({ base: 1, shade: 2, accent: 3 })]).toEqual([1, 2, 3]);
	});
});
