import type { Point } from '@app/component/splash-screen/geometry';
import { facingSpan } from '@app/component/splash-screen/king-horizon';
import type { Span } from '@app/component/splash-screen/king-horizon';
import { whenChanged } from '@app/component/splash-screen/king-motion';
import type { KingFrame, KingPainter, KingPose } from '@app/component/splash-screen/king-motion';
import { RINGS } from '@app/component/splash-screen/king-solid';
import type { Ring } from '@app/component/splash-screen/king-solid';
import { EYE, leaned, projected, swept, unposed } from '@app/component/splash-screen/king-view';
import type { Mark } from '@app/component/splash-screen/king-view';

const TINY = 1e-3;
const UNTANGLE_REACH = 120;

interface Rim {
	readonly ring: Ring;
	readonly span: Span;
}

interface Traced {
	readonly pose: KingPose;
	readonly points: Point[];
}

interface Crossing {
	readonly index: number;
	readonly point: Point;
}

let traced: Traced | undefined;

export function kingContour(pose: KingPose, place: (point: Point) => Point): Point[] {
	return outlineOf(pose).points.map(place);
}

export function kingOutline(pose: KingPose, place: (point: Point) => Point): string {
	const points = kingContour(pose, place).map(({ x, y }) => `${x.toFixed(2)} ${y.toFixed(2)}`);

	return `M${points.join('L')}Z`;
}

export function kingClip(face: HTMLElement): KingPainter {
	return whenChanged(({ pose, width, height }: KingFrame) => {
		const outline = kingOutline(pose, (point) => ({ x: point.x * width, y: point.y * height }));

		face.style.clipPath = `path('${outline}')`;
	});
}

function outlineOf(pose: KingPose): Traced {
	if (
		traced?.pose.turn === pose.turn &&
		traced.pose.lean === pose.lean &&
		traced.pose.pitch === pose.pitch
	) {
		return traced;
	}

	const rims = rimsOf(pose);
	const right = edgeOf(
		rims.map(({ ring, span }) => ({ ring, angle: span.from })),
		pose,
	);
	const left = edgeOf(
		rims.map(({ ring, span }) => ({ ring, angle: span.to })),
		pose,
	);
	const points = [...right, ...left.toReversed()].map((point) => leaned(point, pose));

	traced = { pose, points };

	return traced;
}

function rimsOf(pose: KingPose): Rim[] {
	const eye = unposed(EYE, pose);
	const rims = RINGS.map((ring) => ({ ring, span: facingSpan(ring, eye, pose.turn) }));
	const top = rims.findIndex(({ span }) => isEdge(span));
	const first = rims[top];
	const lid = rims[top - 1];

	return undefined === first || undefined === lid
		? rims
		: [{ ring: first.ring, span: lid.span }, ...rims.slice(top)];
}

function isEdge({ from, to }: Span): boolean {
	return to - from > TINY && to - from < 2 * Math.PI - TINY;
}

function edgeOf(marks: readonly Mark[], pose: KingPose): Point[] {
	return untangle(swept(marks).map((mark) => projected(mark, pose)));
}

function untangle(points: Point[]): Point[] {
	const result: Point[] = [];
	let index = 0;
	let from = points[index];

	while (undefined !== from) {
		const crossing = firstCrossing(points, from, index);

		result.push(from);
		index = crossing?.index ?? index + 1;
		from = crossing?.point ?? points[index];
	}

	return result;
}

function firstCrossing(points: Point[], from: Point, index: number): Crossing | undefined {
	const to = points[index + 1];
	const last = Math.min(points.length - 2, index + UNTANGLE_REACH);
	let first: Crossing | undefined;

	for (let other = index + 2; undefined !== to && other <= last; other++) {
		const start = points[other];
		const end = points[other + 1];
		const point =
			undefined !== start && undefined !== end ? intersection(from, to, start, end) : undefined;

		if (
			undefined !== point &&
			(undefined === first || distance(from, point) < distance(from, first.point))
		) {
			first = { index: other, point };
		}
	}

	return first;
}

function intersection(a: Point, b: Point, c: Point, d: Point): Point | undefined {
	if (Math.max(c.y, d.y) < Math.min(a.y, b.y) || Math.min(c.y, d.y) > Math.max(a.y, b.y)) {
		return undefined;
	}

	const ab = { x: b.x - a.x, y: b.y - a.y };
	const cd = { x: d.x - c.x, y: d.y - c.y };
	const ac = { x: c.x - a.x, y: c.y - a.y };
	const denominator = ab.x * cd.y - ab.y * cd.x;
	const t = (ac.x * cd.y - ac.y * cd.x) / denominator;
	const u = (ac.x * ab.y - ac.y * ab.x) / denominator;

	if (1e-9 > Math.abs(denominator) || 0 >= t || 1 <= t || 0 >= u || 1 <= u) {
		return undefined;
	}

	return { x: a.x + ab.x * t, y: a.y + ab.y * t };
}

function distance(from: Point, to: Point): number {
	return Math.hypot(to.x - from.x, to.y - from.y);
}
