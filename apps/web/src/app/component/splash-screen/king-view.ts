import type { Point } from '@app/component/splash-screen/geometry';
import type { KingPose } from '@app/component/splash-screen/king-motion';
import { KING_HEIGHT, KING_WIDTH } from '@app/component/splash-screen/king-profile';
import { blendedRing, spotAt } from '@app/component/splash-screen/king-solid';
import type { Ring, Spot } from '@app/component/splash-screen/king-solid';

const EYE_DISTANCE = 2000;
const SWEEP_STEP = Math.PI / 36;

export const EYE: Spot = { x: 0, y: 0, z: 1 };

export interface Mark {
	readonly ring: Ring;
	readonly angle: number;
	readonly bleed?: number;
}

export function unposed({ x, y, z }: Spot, pose: KingPose): Spot {
	const across = x * Math.cos(pose.lean) + y * Math.sin(pose.lean);
	const down = y * Math.cos(pose.lean) - x * Math.sin(pose.lean);

	return {
		x: across,
		y: down * Math.cos(pose.pitch) - z * Math.sin(pose.pitch),
		z: down * Math.sin(pose.pitch) + z * Math.cos(pose.pitch),
	};
}

export function swept(marks: readonly Mark[]): Mark[] {
	return marks.flatMap((mark, index) => {
		const previous = marks[index - 1] ?? mark;
		const steps = Math.max(1, Math.ceil(Math.abs(mark.angle - previous.angle) / SWEEP_STEP));

		return Array.from({ length: steps }, (_, step) => {
			const share = (step + 1) / steps;

			return 1 === share
				? mark
				: {
						ring: blendedRing(previous.ring, mark.ring, share),
						angle: mixed(previous.angle, mark.angle, share),
						bleed: mixed(previous.bleed ?? 0, mark.bleed ?? 0, share),
					};
		});
	});
}

export function projected({ ring, angle, bleed = 0 }: Mark, pose: KingPose): Point {
	const { x, y, z } = spotAt(ring, angle, pose.turn);
	const down = y * Math.cos(pose.pitch) + z * Math.sin(pose.pitch);

	return { x: x * perspective(y, z, pose) + bleed, y: down * perspective(y, 0, pose) };
}

export function leaned(point: Point, pose: KingPose): Point {
	const cos = Math.cos(pose.lean);
	const sin = Math.sin(pose.lean);

	return {
		x: 0.5 + (point.x * cos - point.y * sin) / KING_WIDTH,
		y: 0.5 + (point.x * sin + point.y * cos) / KING_HEIGHT,
	};
}

function mixed(from: number, to: number, share: number): number {
	return from + (to - from) * share;
}

function perspective(y: number, z: number, pose: KingPose): number {
	const depth = z * Math.cos(pose.pitch) - y * Math.sin(pose.pitch);

	return EYE_DISTANCE / (EYE_DISTANCE - depth);
}
