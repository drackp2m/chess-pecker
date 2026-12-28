import { SquareTint } from '@app/definition/board-material.constant';

export type SceneColors = readonly [board: string, ...marks: string[]];

const NEUTRAL = [1, 1, 1] as const;

const LUMINANCE = [0.2126, 0.7152, 0.0722] as const;

export function hueUniform(color: string): Float32Array {
	const parts = color.match(/[\d.]+/g) ?? [];
	const [red, green, blue] = parts.map((part) => Math.max(1, Number(part)));

	if (undefined === red || undefined === green || undefined === blue) {
		return new Float32Array(NEUTRAL);
	}

	const light = red * LUMINANCE[0] + green * LUMINANCE[1] + blue * LUMINANCE[2];

	return new Float32Array([red, green, blue].map((part) => part / light));
}

export function deepHueUniform(color: string): Float32Array {
	const hue = hueUniform(color);
	const strongest = Math.max(...hue);

	return hue.map((part) => part / strongest);
}

export function hueUniforms([board, ...marks]: SceneColors): Float32Array {
	return new Float32Array([
		...hueUniform(board),
		...marks.flatMap((color) => [...deepHueUniform(color)]),
	]);
}

export function tintUniform({ base, shade, accent }: SquareTint): Float32Array {
	return new Float32Array([base, shade, accent]);
}
