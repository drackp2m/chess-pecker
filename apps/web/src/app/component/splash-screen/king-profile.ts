export const KING_WIDTH = 268;
export const KING_HEIGHT = 666;
const SAMPLE_PX = 6;
const MIN_STEPS = 2;
const KING_PROFILE: readonly Knot[] = [
	[0, 0],
	[16, 0],
	[25, 7],
	[37, 13],
	[37, 23],
	[27, 31],
	[33, 38],
	[56, 41],
	[56, 48],
	[56, 68],
	[56, 77],
	[40, 82],
	[37, 90],
	[37, 101],
	[46, 110],
	[75, 118],
	[93, 129],
	[95, 141],
	[89, 154],
	[71, 186],
	[57, 210],
	[51, 221],
	[59, 226],
	[56, 233],
	[50, 236],
	[50, 249],
	[54, 254],
	[73, 255],
	[79, 268],
	[80, 273],
	[99, 274],
	[101, 285],
	[90, 293],
	[60, 296],
	[48, 298],
	[47, 318],
	[45, 356],
	[47, 400],
	[52, 440],
	[59, 470],
	[66, 491],
	[81, 494],
	[85, 505],
	[77, 511],
	[77, 522],
	[92, 545],
	[112, 562],
	[129, 580],
	[133, 594],
	[133, 607],
	[125, 611],
	[125, 616],
	[134, 619],
	[134, 630],
	[134, 650],
	[134, 666],
	[130, 666],
];

type Knot = readonly [number, number];

type Weights = readonly [number, number, number, number];

export interface ProfilePoint {
	readonly at: number;
	readonly r: number;
	readonly y: number;
	readonly nr: number;
	readonly ny: number;
}

export function profileAt(at: number): ProfilePoint {
	const start = Math.min(KING_PROFILE.length - 1, Math.floor(at));
	const knots = [start - 1, start, start + 1, start + 2].map(knotAt);
	const [r, y] = blended(knots, positionWeights(at - start));
	const [out, down] = blended(knots, slopeWeights(at - start));
	const length = Math.hypot(out, down);

	return 0 < length
		? { at, r, y, nr: down / length, ny: -out / length }
		: { at, r, y, nr: 0, ny: 0 < at ? 1 : -1 };
}

export function profileStops(): number[] {
	const stops = KING_PROFILE.flatMap((_, start) => {
		const from = profileAt(start);
		const to = profileAt(start + 1);
		const reach = Math.hypot(to.r - from.r, to.y - from.y);
		const steps = Math.max(MIN_STEPS, Math.ceil(reach / SAMPLE_PX));

		return Array.from({ length: steps }, (_, step) => start + (step + 0.5) / steps);
	});

	return [0, ...stops, KING_PROFILE.length];
}

function knotAt(index: number): Knot {
	return KING_PROFILE[Math.min(KING_PROFILE.length - 1, Math.max(0, index))] ?? [0, 0];
}

function blended(knots: readonly Knot[], weights: Weights): Knot {
	return knots.reduce<Knot>(
		([r, y], knot, index) => {
			const weight = weights[index] ?? 0;

			return [r + weight * knot[0], y + weight * knot[1]];
		},
		[0, 0],
	);
}

function positionWeights(t: number): Weights {
	const s = 1 - t;

	return [
		s ** 3 / 6,
		(3 * t ** 3 - 6 * t ** 2 + 4) / 6,
		(3 * s ** 3 - 6 * s ** 2 + 4) / 6,
		t ** 3 / 6,
	];
}

function slopeWeights(t: number): Weights {
	const s = 1 - t;

	return [-(s ** 2) / 2, (3 * t ** 2 - 4 * t) / 2, (4 * s - 3 * s ** 2) / 2, t ** 2 / 2];
}
