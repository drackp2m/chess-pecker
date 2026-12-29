const SECOND_MS = 1000;
const SPIN_MS = 8000;
const WOBBLE = (10 * Math.PI) / 180;
const FULL_TURN = 2 * Math.PI;
const SHEEN_SPIN_S = 12;
const SHEEN_SPREAD = 0.2;
const TILT_START = FULL_TURN * Math.random();
const CROSS_START = FULL_TURN * Math.random();

export interface KingPose {
	readonly turn: number;
	readonly lean: number;
	readonly pitch: number;
}

export interface KingFrame {
	readonly time: number;
	readonly pose: KingPose;
	readonly width: number;
	readonly height: number;
}

export type KingPainter = (frame: KingFrame) => void;

export interface KingSheen {
	readonly start: string;
	readonly spin: string;
}

export const KING_REST: KingPose = { turn: Math.PI / 6, lean: 0, pitch: 0 };

export function kingPose(now: number): KingPose {
	const spun = (FULL_TURN * now) / SPIN_MS;
	const tilt = (spun + TILT_START) % FULL_TURN;

	return {
		turn: (spun + CROSS_START) % FULL_TURN,
		lean: WOBBLE * Math.cos(tilt),
		pitch: WOBBLE * Math.sin(tilt),
	};
}

export function kingSheen(): KingSheen {
	const spin = SHEEN_SPIN_S * (1 + SHEEN_SPREAD * (2 * Math.random() - 1));

	return { start: `${Math.random().toFixed(3)}turn`, spin: `${spin.toFixed(2)}s` };
}

export function animateKing(face: HTMLElement, painters: readonly KingPainter[]): void {
	const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	const animate = (now: number): void => {
		if (!face.isConnected) {
			return;
		}

		const frame = {
			time: still ? 0 : now / SECOND_MS,
			pose: still ? KING_REST : kingPose(now),
			width: face.offsetWidth,
			height: face.offsetHeight,
		};

		for (const paint of painters) {
			paint(frame);
		}

		requestAnimationFrame(animate);
	};

	animate(performance.now());
}

export function whenChanged<T>(paint: (scene: T) => void): (scene: T) => void {
	let drawn = '';

	return (scene) => {
		const key = JSON.stringify(scene);

		if (key !== drawn) {
			drawn = key;
			paint(scene);
		}
	};
}
