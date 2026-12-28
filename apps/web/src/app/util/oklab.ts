import { Lch } from '@app/definition/board-highlight.constant';

const FIT_STEPS = 12;

const SLACK = 0.0005;

export interface Lab {
	readonly lightness: number;
	readonly a: number;
	readonly b: number;
}

export function labOfColor(color: string): Lab | undefined {
	const parts = color.match(/[\d.]+/g) ?? [];
	const [red, green, blue] = parts.map((part) => linearOf(Number(part) / 255));

	if (undefined === red || undefined === green || undefined === blue) {
		return undefined;
	}

	const long = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
	const medium = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
	const short = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);

	return {
		lightness: 0.2104542553 * long + 0.793617785 * medium - 0.0040720468 * short,
		a: 1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short,
		b: 0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short,
	};
}

export function labOfLch({ lightness, chroma, hue }: Lch): Lab {
	const turn = (hue * Math.PI) / 180;

	return { lightness, a: chroma * Math.cos(turn), b: chroma * Math.sin(turn) };
}

export function colorOfLch(lch: Lch): string {
	const channels = channelsOfLch(lch).map((channel) => channelOf(channel).toString());

	return `rgb(${channels.join(' ')})`;
}

export function fitChroma(lch: Lch): Lch {
	if (isShowable(lch)) {
		return lch;
	}

	let chroma = 0;

	for (let step = 1; step <= FIT_STEPS; step++) {
		const next = chroma + lch.chroma / 2 ** step;

		chroma = isShowable({ ...lch, chroma: next }) ? next : chroma;
	}

	return { ...lch, chroma };
}

export function labDistance(from: Lab, to: Lab): number {
	return Math.hypot(from.lightness - to.lightness, from.a - to.a, from.b - to.b);
}

function channelsOfLch(lch: Lch): readonly number[] {
	const { lightness, a, b } = labOfLch(lch);
	const long = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const medium = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const short = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;

	return [
		4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
		-1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
		-0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
	];
}

function isShowable(lch: Lch): boolean {
	return channelsOfLch(lch).every((channel) => -SLACK <= channel && 1 + SLACK >= channel);
}

function channelOf(linear: number): number {
	const light = Math.min(1, Math.max(0, linear));
	const encoded = 0.0031308 >= light ? 12.92 * light : 1.055 * light ** (1 / 2.4) - 0.055;

	return Math.round(255 * encoded);
}

function linearOf(channel: number): number {
	return 0.04045 >= channel ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}
