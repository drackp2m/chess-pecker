import { KING_HEIGHT, profileAt, profileStops } from '@app/component/splash-screen/king-profile';
import type { ProfilePoint } from '@app/component/splash-screen/king-profile';

const KING_MIDDLE = KING_HEIGHT / 2;
const CROSS_DEPTH = 24;
const CROSS_FROM = 100;
const CROSS_TO = 112;
const CROSS_POWER = 6;
const BODY_POWER = 2;
const TINY = 1e-3;

export interface Spot {
	readonly x: number;
	readonly y: number;
	readonly z: number;
}

export interface Ring extends ProfilePoint {
	readonly depth: number;
	readonly spread: number;
	readonly power: number;
}

export const RINGS: readonly Ring[] = profileStops().map(ringAt);

export const CROSS_RINGS = RINGS.filter((ring) => !isRound(ring)).length;

export const WIDEST = Math.max(...RINGS.map((ring) => ring.r));

export function isRound(ring: Ring): boolean {
	return BODY_POWER === ring.power;
}

export function ringAt(at: number): Ring {
	const point = profileAt(at);
	const r = Math.max(TINY, point.r);
	const t = Math.min(1, Math.max(0, (point.y - CROSS_FROM) / (CROSS_TO - CROSS_FROM)));
	const body = t * t * (3 - 2 * t);
	const growth = (6 * t * (1 - t)) / (CROSS_TO - CROSS_FROM);
	const isThin = r < CROSS_DEPTH;

	return {
		...point,
		r,
		y: point.y - KING_MIDDLE,
		depth: isThin ? r : CROSS_DEPTH + (r - CROSS_DEPTH) * body,
		spread: isThin ? -point.ny : growth * (r - CROSS_DEPTH) * point.nr - body * point.ny,
		power: CROSS_POWER + (BODY_POWER - CROSS_POWER) * body,
	};
}

export function blendedRing(from: Ring, to: Ring, share: number): Ring {
	const blend = (start: number, end: number): number => start + (end - start) * share;

	return {
		at: blend(from.at, to.at),
		r: blend(from.r, to.r),
		y: blend(from.y, to.y),
		nr: blend(from.nr, to.nr),
		ny: blend(from.ny, to.ny),
		depth: blend(from.depth, to.depth),
		spread: blend(from.spread, to.spread),
		power: blend(from.power, to.power),
	};
}

export function spotAt(ring: Ring, angle: number, turn: number): Spot {
	if (isRound(ring)) {
		return { x: ring.r * Math.cos(angle), y: ring.y, z: ring.r * Math.sin(angle) };
	}

	const across = Math.cos(angle - turn);
	const deep = Math.sin(angle - turn);
	const size = (share(across, ring.r, ring) + share(deep, ring.depth, ring)) ** (-1 / ring.power);

	return { x: size * Math.cos(angle), y: ring.y, z: size * Math.sin(angle) };
}

export function facing(ring: Ring, spot: Spot, way: Spot, turn: number): number {
	const { across, deep } = unturned(spot, turn);
	const aim = unturned(way, turn);
	const wide = share(across, ring.r, ring);
	const thick = share(deep, ring.depth, ring);
	const flat =
		(0 === across ? 0 : (wide / across) * aim.across) +
		(0 === deep ? 0 : (thick / deep) * aim.deep);

	return ring.nr * flat + way.y * ((wide * ring.ny) / ring.r - (thick * ring.spread) / ring.depth);
}

export function holds(ring: Ring, x: number, z: number, turn: number): boolean {
	if (x ** 2 + z ** 2 >= ring.r ** 2 + ring.depth ** 2) {
		return false;
	}

	const { across, deep } = unturned({ x, y: ring.y, z }, turn);

	return 1 > share(across, ring.r, ring) + share(deep, ring.depth, ring);
}

function share(length: number, half: number, { power }: Ring): number {
	return Math.abs(length / half) ** power;
}

function unturned({ x, z }: Spot, turn: number): { across: number; deep: number } {
	const cos = Math.cos(turn);
	const sin = Math.sin(turn);

	return { across: x * cos + z * sin, deep: z * cos - x * sin };
}
