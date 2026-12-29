import {
	CROSS_RINGS,
	RINGS,
	WIDEST,
	facing,
	holds,
	isRound,
	spotAt,
} from '@app/component/splash-screen/king-solid';
import type { Ring, Spot } from '@app/component/splash-screen/king-solid';

const TRIM_STEP = Math.PI / 24;
const TRIM_HALVINGS = 7;
const TINY = 1e-6;

export interface Span {
	readonly from: number;
	readonly to: number;
}

export function facingSpan(ring: Ring, way: Spot, turn: number): Span {
	if (isRound(ring)) {
		return spanAround(way, Math.acos(clamped(facingLimit(ring, way))));
	}

	return trimmed(spanAround(way, Math.PI), (angle) => isAverted(ring, angle, way, turn));
}

export function openSpan(ring: Ring, index: number, way: Spot, turn: number, slack = 0): Span {
	if (isRound(ring)) {
		const span = spanAround(way, Math.acos(clamped(roundLimit(ring, index, way, slack))));

		return 0 > way.y
			? trimmed(span, (angle) => isBlocked(spotAt(ring, angle, turn), CROSS_RINGS, way, turn))
			: span;
	}

	return trimmed(
		spanAround(way, Math.PI),
		(angle) =>
			isAverted(ring, angle, way, turn) || isBlocked(spotAt(ring, angle, turn), index, way, turn),
	);
}

function spanAround(way: Spot, reach: number): Span {
	const centre = Math.atan2(way.z, way.x);

	return { from: centre - reach, to: centre + reach };
}

function trimmed({ from, to }: Span, isShut: (angle: number) => boolean): Span {
	const middle = (from + to) / 2;

	return { from: trimmedEnd(from, middle, isShut), to: trimmedEnd(to, middle, isShut) };
}

function trimmedEnd(end: number, middle: number, isShut: (angle: number) => boolean): number {
	const step = Math.sign(middle - end) * TRIM_STEP;
	let shut = end;
	let open = end;

	while (isShut(open)) {
		shut = open;

		if (Math.abs(middle - open) <= TRIM_STEP) {
			return middle;
		}

		open += step;
	}

	for (let halving = 0; shut !== open && halving < TRIM_HALVINGS; halving++) {
		const half = (shut + open) / 2;

		if (isShut(half)) {
			shut = half;
		} else {
			open = half;
		}
	}

	return open;
}

function isAverted(ring: Ring, angle: number, way: Spot, turn: number): boolean {
	return 0 > facing(ring, spotAt(ring, angle, turn), way, turn);
}

function facingLimit(ring: Ring, way: Spot): number {
	return (-ring.ny * way.y) / (Math.max(TINY, ring.nr) * Math.hypot(way.x, way.z));
}

function roundLimit(ring: Ring, index: number, way: Spot, slack: number): number {
	const flat = Math.hypot(way.x, way.z);
	const step = Math.sign(way.y);
	let limit = facingLimit(ring, way);

	for (let next = index - step; index !== next; next += step) {
		const other = RINGS[next];
		const reach = undefined === other ? 0 : ((other.y - ring.y) / way.y) * flat;

		if (undefined === other || !isRound(other) || reach > ring.r + WIDEST) {
			break;
		}

		if (0 < reach) {
			const gap = (other.r - slack) ** 2 - ring.r ** 2 - reach ** 2;

			limit = Math.max(limit, gap / (2 * ring.r * reach));
		}
	}

	return limit;
}

function isBlocked(spot: Spot, index: number, way: Spot, turn: number): boolean {
	const flat = Math.hypot(way.x, way.z);
	const step = Math.sign(way.y);

	for (let next = index - step; index !== next; next += step) {
		const other = RINGS[next];
		const away = undefined === other ? 0 : (other.y - spot.y) / way.y;

		if (undefined === other || away * flat > WIDEST + Math.hypot(spot.x, spot.z)) {
			return false;
		}

		if (0 < away && holds(other, spot.x + away * way.x, spot.z + away * way.z, turn)) {
			return true;
		}
	}

	return false;
}

function clamped(value: number): number {
	return Math.min(1, Math.max(-1, value));
}
