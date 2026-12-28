const NEUTRAL = [1, 1, 1] as const;

const LUMINANCE = [0.2126, 0.7152, 0.0722] as const;

export function tintUniform(color: string, amount: number): Float32Array {
	const parts = color.match(/[\d.]+/g) ?? [];
	const [red, green, blue] = parts.map((part) => Math.max(1, Number(part)));

	if (undefined === red || undefined === green || undefined === blue) {
		return new Float32Array(NEUTRAL);
	}

	const light = red * LUMINANCE[0] + green * LUMINANCE[1] + blue * LUMINANCE[2];

	return new Float32Array([red, green, blue].map((part) => (part / light) ** amount));
}
