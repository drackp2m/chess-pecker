import { KNOT_COUNT, MAPLE_KNOTS, SAPELE_KNOTS } from '@app/definition/board-knot.constant';
import { scatter } from '@app/util/board-scatter';
import { seededRandom } from '@app/util/board-texture';

export interface Knot {
	readonly x: number;
	readonly y: number;
	readonly height: number;
	readonly length: number;
}

const KNOT_SEED = 0x51_7c_c1;
const MARGIN = 0.6;
const APART_ALONG = 2.8;
const APART_ACROSS = 1.7;

export function knotsOf(seed: number, size: number): readonly Knot[] {
	const random = seededRandom(seed ^ KNOT_SEED);

	return [...placeKnots(MAPLE_KNOTS, size, random), ...placeKnots(SAPELE_KNOTS, size, random)];
}

export function knotUniform(knots: readonly Knot[]): Float32Array {
	const values = knots.flatMap(({ x, y, height, length }) => [x, y, height, length]);

	return new Float32Array(values.slice(0, KNOT_COUNT * 4));
}

function placeKnots(count: number, size: number, random: () => number): readonly Knot[] {
	return scatter(count, () => drawKnot(size, random), isClose);
}

function drawKnot(size: number, random: () => number): Knot {
	const height = 0.14 + 0.08 * random();

	return {
		x: MARGIN + random() * (size - 2 * MARGIN),
		y: MARGIN + random() * (size - 2 * MARGIN),
		height,
		length: height * (2.1 + 0.4 * random()),
	};
}

function isClose(knot: Knot, other: Knot): boolean {
	return 1 > Math.hypot((knot.x - other.x) / APART_ALONG, (knot.y - other.y) / APART_ACROSS);
}
