import { ChessFen } from './chess-fen';
import { ChessGameRecord } from './chess-game-record';
import { ChessLineWalk, ChessLineWalker } from './chess-line-walk';
import { ChessFreePlayRepair, ChessFreePlayRun, ChessGameEvent } from './chess.type';

const RESTART = 0;
const HINT = '?';

interface Ceiling {
	readonly at: number;
	readonly units: number;
}

interface Candidate {
	readonly units: number;
	readonly cursor: number;
}

interface Opening {
	readonly walk: ChessLineWalk;
	readonly candidates: readonly Candidate[];
}

export abstract class ChessFreePlayRecord {
	static repair(
		startFen: string,
		record: readonly ChessGameEvent[],
		runs: readonly ChessFreePlayRun[],
	): ChessFreePlayRepair {
		const placed: ChessFreePlayRun[] = [];
		let ceiling: Ceiling | undefined;

		for (const run of [...runs].reverse()) {
			const limit = ceiling?.at === run.at ? ceiling.units : Number.POSITIVE_INFINITY;
			const units = this.anchor(startFen, record, run, limit);

			if (undefined !== units) {
				placed.unshift({ at: units, events: run.events });
				ceiling = { at: run.at, units };
			}
		}

		return { runs: placed, dropped: runs.length - placed.length };
	}

	private static anchor(
		startFen: string,
		record: readonly ChessGameEvent[],
		run: ChessFreePlayRun,
		limit: number,
	): number | undefined {
		const opening = this.opening(startFen, record, run.at);

		if (undefined === opening) {
			return undefined;
		}

		return opening.candidates.find(
			(candidate) =>
				candidate.units <= limit && this.fits(opening.walk, candidate.cursor, run.events),
		)?.units;
	}

	private static opening(
		startFen: string,
		record: readonly ChessGameEvent[],
		at: number,
	): Opening | undefined {
		if (!Number.isInteger(at) || 0 > at || record.length < at || !ChessFen.isValid(startFen)) {
			return undefined;
		}

		const last = record[at - 1];
		const step = 'number' === typeof last && RESTART !== last ? last : undefined;
		const before = record.slice(0, undefined === step ? at : at - 1);
		const walk = this.walk(startFen, before);

		if (undefined === walk || (undefined !== step && !Number.isInteger(step))) {
			return undefined;
		}

		return { walk, candidates: this.candidates(walk, ChessGameRecord.units(before), step) };
	}

	private static candidates(
		walk: ChessLineWalk,
		units: number,
		step: number | undefined,
	): Candidate[] {
		if (undefined === step) {
			return [{ units, cursor: walk.cursor }];
		}

		return Array.from({ length: Math.abs(step) }, (_, index) => {
			const plies = Math.abs(step) - index;

			return { units: units + plies, cursor: walk.cursor + Math.sign(step) * plies };
		});
	}

	private static walk(
		startFen: string,
		events: readonly ChessGameEvent[],
	): ChessLineWalk | undefined {
		const walk = ChessLineWalker.start(ChessFen.parse(startFen));

		return events.every((event) => this.follow(walk, event)) ? walk : undefined;
	}

	private static fits(
		opening: ChessLineWalk,
		cursor: number,
		events: readonly ChessGameEvent[],
	): boolean {
		if (!ChessLineWalker.isOnLine(opening, cursor)) {
			return false;
		}

		const walk = ChessLineWalker.fork(opening, cursor);
		const restart = events.indexOf(RESTART);
		const checked = -1 === restart ? events : events.slice(0, restart);

		return checked.every((event) => this.follow(walk, event));
	}

	private static follow(walk: ChessLineWalk, event: ChessGameEvent): boolean {
		if (HINT === event) {
			return true;
		}

		if (RESTART === event) {
			walk.cursor = Math.min(1, walk.positions.length - 1);

			return true;
		}

		return 'string' === typeof event
			? ChessLineWalker.play(walk, event)
			: ChessLineWalker.step(walk, event);
	}
}
