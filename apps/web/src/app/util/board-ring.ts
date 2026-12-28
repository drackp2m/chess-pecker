import { MIN_RINGS, RING_COUNT } from '@app/definition/board-ring.constant';
import { scatter } from '@app/util/board-scatter';
import { seededRandom } from '@app/util/board-texture';

export interface Ring {
	readonly x: number;
	readonly y: number;
	readonly radius: number;
	readonly variant: number;
	readonly gapAngle: number;
	readonly gapReach: number;
	readonly relief: 1 | -1;
	readonly spiral: number;
}

const RING_SEED = 0x2f_9b_e3;
const MARGIN = 0.3;
const APART = 0.6;
const CLOSED_SHARE = 0.2;
const CLOSED_REACH = -0.6;
const MAX_GAP_REACH = 0.6;
const MAX_SPIRAL = 0.22;
const RING_FLOATS = 8;

export function ringsOf(seed: number, size: number): readonly Ring[] {
	const random = seededRandom(seed ^ RING_SEED);
	const count = MIN_RINGS + Math.floor(random() * (RING_COUNT - MIN_RINGS + 1));

	return scatter(count, (index) => drawRing(0 === index, size, random), isClose);
}

export function ringUniform(rings: readonly Ring[]): Float32Array {
	const values = new Float32Array(RING_COUNT * RING_FLOATS);

	for (const [index, ring] of rings.slice(0, RING_COUNT).entries()) {
		const place = [ring.x, ring.y, ring.radius, ring.variant];
		const shape = [ring.gapAngle, ring.gapReach, ring.relief, ring.spiral];

		values.set([...place, ...shape], index * RING_FLOATS);
	}

	return values;
}

function drawRing(isLarge: boolean, size: number, random: () => number): Ring {
	const radius = isLarge ? 0.6 + 0.35 * random() : 0.29 + 0.14 * random();
	const edge = radius + MARGIN;
	const isClosed = CLOSED_SHARE > random();

	return {
		x: edge + random() * (size - 2 * edge),
		y: edge + random() * (size - 2 * edge),
		radius,
		variant: random(),
		gapAngle: random() * 2 * Math.PI,
		gapReach: isClosed ? CLOSED_REACH : random() * MAX_GAP_REACH,
		relief: 0.5 > random() ? 1 : -1,
		spiral: isClosed ? 0 : (random() * 2 - 1) * MAX_SPIRAL,
	};
}

function isClose(ring: Ring, other: Ring): boolean {
	return Math.hypot(ring.x - other.x, ring.y - other.y) < ring.radius + other.radius + APART;
}
