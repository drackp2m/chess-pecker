import type { Point } from '@app/component/splash-screen/geometry';
import { openSpan } from '@app/component/splash-screen/king-horizon';
import type { Span } from '@app/component/splash-screen/king-horizon';
import { whenChanged } from '@app/component/splash-screen/king-motion';
import type { KingFrame, KingPainter, KingPose } from '@app/component/splash-screen/king-motion';
import { KING_HEIGHT, KING_WIDTH } from '@app/component/splash-screen/king-profile';
import { RINGS, ringAt } from '@app/component/splash-screen/king-solid';
import type { Ring, Spot } from '@app/component/splash-screen/king-solid';
import { EYE, leaned, projected, swept, unposed } from '@app/component/splash-screen/king-view';
import type { Mark } from '@app/component/splash-screen/king-view';

const LIGHT: Spot = { x: -0.7, y: -0.48, z: 0.53 };
const TURN = 2 * Math.PI;
const BASE_STEPS = 48;
const BLEED = 1.2;
const SLACK = 0.8;
const MAX_LEAP = Math.PI / 20;
const MAX_SPLITS = 4;

interface Slice {
	readonly ring: Ring;
	readonly seen: Span;
	readonly lit: Span;
}

interface Shade {
	readonly ring: Ring;
	readonly inner: number;
	readonly outer: number;
}

export function kingShadow(shade: SVGPathElement): KingPainter {
	return whenChanged(({ pose }: KingFrame) => {
		shade.setAttribute('d', shadowPath(pose));
	});
}

export function shadowPath(pose: KingPose): string {
	const slices = slicesOf(pose);
	const shapes = [
		stripOf(slices.map(rightShade), pose, BLEED),
		stripOf(slices.map(leftShade), pose, -BLEED).reverse(),
		...(0 < unposed(EYE, pose).y ? [baseOf(pose)] : []),
	];

	return shapes.map((points) => pathOf(points, pose)).join('');
}

function slicesOf(pose: KingPose): Slice[] {
	const light = unposed(LIGHT, pose);
	const eye = unposed(EYE, pose);
	const cut = (ring: Ring, index: number): Slice => ({
		ring,
		seen: openSpan(ring, index, eye, pose.turn, SLACK),
		lit: openSpan(ring, index, light, pose.turn),
	});
	const slices = RINGS.map(cut);

	return slices.flatMap((slice, index) => {
		const next = slices[index + 1];

		return undefined === next
			? [slice]
			: [slice, ...between(slice, next, (ring) => cut(ring, index), MAX_SPLITS)];
	});
}

function between(from: Slice, to: Slice, cut: (ring: Ring) => Slice, splits: number): Slice[] {
	if (0 === splits || MAX_LEAP > leapOf(from, to)) {
		return [];
	}

	const middle = cut(ringAt((from.ring.at + to.ring.at) / 2));

	return [
		...between(from, middle, cut, splits - 1),
		middle,
		...between(middle, to, cut, splits - 1),
	];
}

function leapOf(from: Slice, to: Slice): number {
	return Math.max(
		Math.abs(from.lit.from - to.lit.from),
		Math.abs(from.lit.to - to.lit.to),
		Math.abs(from.seen.from - to.seen.from),
		Math.abs(from.seen.to - to.seen.to),
	);
}

function rightShade({ ring, seen, lit }: Slice): Shade {
	const inner = Math.min(seen.to, Math.max(seen.from, lit.from));

	return { ring, inner, outer: Math.min(inner, Math.max(seen.from, lit.to - TURN)) };
}

function leftShade({ ring, seen, lit }: Slice): Shade {
	const inner = Math.max(seen.from, Math.min(seen.to, lit.to));

	return { ring, inner, outer: Math.max(inner, Math.min(seen.to, lit.from + TURN)) };
}

function stripOf(shades: readonly Shade[], pose: KingPose, bleed: number): Point[] {
	const near = swept(shades.map(({ ring, inner }) => ({ ring, angle: inner })));
	const far = swept(
		shades.map(({ ring, inner, outer }) => ({
			ring,
			angle: outer,
			bleed: inner === outer ? 0 : bleed,
		})),
	);

	return [...near, ...far.toReversed()].map((mark) => projected(mark, pose));
}

function baseOf(pose: KingPose): Point[] {
	return RINGS.slice(-1).flatMap((ring) =>
		Array.from({ length: BASE_STEPS }, (_, step): Mark => ({
			ring,
			angle: (step * TURN) / BASE_STEPS,
		})).map((mark) => projected(mark, pose)),
	);
}

function pathOf(points: readonly Point[], pose: KingPose): string {
	const spots = points
		.map((point) => leaned(point, pose))
		.map(({ x, y }) => `${(x * KING_WIDTH).toFixed(1)} ${(y * KING_HEIGHT).toFixed(1)}`);

	return `M${spots.join('L')}Z`;
}
