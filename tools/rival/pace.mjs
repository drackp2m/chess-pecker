import { oppositeColor, plyClocks } from './packages.mjs';
import { between, clamp } from './util.mjs';

const MOVES_PER_GAME = 40;
const INCREMENT_SHARE = 0.8;
const RECENT_MOVES = 5;
const LEAST_THINK_MS = 400;

const SLOW_DEFAULT_MS = 20_000;
const SLOW_LEAST_MS = 3_000;
const SLOW_MOST_MS = 60_000;

export function thinkMs({ control, clock, clocked, color, rival }) {
	const rivalMs = recentPaceOf(clocked, rival);
	const jitter = between(0.5, 1.5);

	if ('move' === control.kind) {
		const pace = clamp(rivalMs ?? SLOW_DEFAULT_MS, SLOW_LEAST_MS, SLOW_MOST_MS);

		return clamp(pace * jitter, SLOW_LEAST_MS, SLOW_MOST_MS);
	}

	const { initialMs, incrementMs, delayMs } = control;
	const average = initialMs / MOVES_PER_GAME + incrementMs * INCREMENT_SHARE + delayMs;
	const pace =
		undefined === rivalMs ? average : Math.sqrt(average * clamp(rivalMs, average / 5, average * 3));

	return Math.max(LEAST_THINK_MS, Math.min(pace * jitter, clock[color] / 10 + delayMs));
}

function recentPaceOf(clocked, rival) {
	const times = plyClocks(clocked)
		.flatMap(({ tookMs }, ply) =>
			0 < ply && rival === moverOf(clocked.startTurn, ply) ? (tookMs[rival] ?? []) : [],
		)
		.slice(-RECENT_MOVES);

	return 2 > times.length
		? undefined
		: times.reduce((total, time) => total + time, 0) / times.length;
}

function moverOf(startTurn, ply) {
	return 1 === ply % 2 ? startTurn : oppositeColor(startTurn);
}
