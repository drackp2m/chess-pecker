import { describe, expect, it } from 'vitest';

import { colorOfLch, fitChroma, labDistance, labOfColor, labOfLch } from '@app/util/oklab';

const ORIGIN = { lightness: 0, a: 0, b: 0 };

describe('labOfColor', () => {
	it('is undefined when the colour cannot be read', () => {
		expect(labOfColor('')).toBeUndefined();
	});

	it('goes from no lightness in black to all of it in white, with no hue', () => {
		expect(labDistance(labOfColor('rgb(0, 0, 0)') ?? ORIGIN, ORIGIN)).toBeCloseTo(0);

		const white = labOfColor('rgb(255, 255, 255)');

		expect(white?.lightness).toBeCloseTo(1);
		expect(white?.a).toBeCloseTo(0);
		expect(white?.b).toBeCloseTo(0);
	});

	it('reads pure red the way the CSS specification does', () => {
		const red = labOfColor('rgb(255, 0, 0)') ?? ORIGIN;

		expect(red.lightness).toBeCloseTo(0.628, 3);
		expect(Math.hypot(red.a, red.b)).toBeCloseTo(0.258, 3);
	});
});

describe('colorOfLch', () => {
	it('comes back to the same colour', () => {
		const lch = { lightness: 0.6, chroma: 0.1, hue: 145 };
		const back = labOfColor(colorOfLch(lch)) ?? ORIGIN;

		expect(labDistance(back, labOfLch(lch))).toBeLessThan(0.005);
	});

	it('stays inside what a screen can show', () => {
		expect(colorOfLch({ lightness: 1, chroma: 0, hue: 0 })).toBe('rgb(255 255 255)');
		expect(colorOfLch({ lightness: 0.6, chroma: 0.4, hue: 27 })).toMatch(/^rgb\(255 0 \d+\)$/);
	});
});

describe('fitChroma', () => {
	it('leaves alone a colour that a screen can show', () => {
		const lch = { lightness: 0.6, chroma: 0.1, hue: 145 };

		expect(fitChroma(lch)).toBe(lch);
	});

	it('gives up chroma, and never lightness or hue, until the colour can be shown', () => {
		const fitted = fitChroma({ lightness: 0.95, chroma: 0.2, hue: 27 });
		const shown = labOfColor(colorOfLch(fitted)) ?? ORIGIN;

		expect(fitted).toMatchObject({ lightness: 0.95, hue: 27 });
		expect(fitted.chroma).toBeGreaterThan(0);
		expect(fitted.chroma).toBeLessThan(0.2);
		expect(labDistance(shown, labOfLch(fitted))).toBeLessThan(0.005);
	});
});

describe('labOfLch', () => {
	it('turns the hue around the chroma', () => {
		const { lightness, a, b } = labOfLch({ lightness: 0.5, chroma: 0.1, hue: 90 });

		expect(lightness).toBe(0.5);
		expect(a).toBeCloseTo(0);
		expect(b).toBeCloseTo(0.1);
	});
});
