import { ChessFen } from './chess-fen';
import { ChessRecord } from './chess-record';
import { ChessReplayDraft, ChessReplayer } from './chess-replayer';
import { ChessEvent, ChessExploration, ChessExplorationRepair } from './chess.type';

const RESTART = 0;
const HINT = '?';

interface Ceiling {
	readonly index: number;
	readonly at: number;
}

interface Candidate {
	readonly at: number;
	readonly cursor: number;
}

interface Opening {
	readonly draft: ChessReplayDraft;
	readonly candidates: readonly Candidate[];
}

export abstract class ChessExplorations {
	static repair(
		startFen: string,
		record: readonly ChessEvent[],
		explorations: readonly ChessExploration[],
	): ChessExplorationRepair {
		const placed: ChessExploration[] = [];
		let ceiling: Ceiling | undefined;

		for (const { at: index, events } of [...explorations].reverse()) {
			const limit = ceiling?.index === index ? ceiling.at : Number.POSITIVE_INFINITY;
			const at = this.anchor(this.opening(startFen, record, index), events, limit);

			if (undefined !== at) {
				placed.unshift({ at, events });
				ceiling = { index, at };
			}
		}

		return { explorations: placed, dropped: explorations.length - placed.length };
	}

	private static anchor(
		opening: Opening | undefined,
		events: readonly ChessEvent[],
		limit: number,
	): number | undefined {
		return opening?.candidates.find(
			(candidate) => candidate.at <= limit && this.fits(opening.draft, candidate.cursor, events),
		)?.at;
	}

	private static opening(
		startFen: string,
		record: readonly ChessEvent[],
		index: number,
	): Opening | undefined {
		if (
			!Number.isInteger(index) ||
			0 > index ||
			record.length < index ||
			!ChessFen.isValid(startFen)
		) {
			return undefined;
		}

		const last = record[index - 1];
		const step = 'number' === typeof last && RESTART !== last ? last : undefined;
		const before = record.slice(0, undefined === step ? index : index - 1);
		const draft = this.walk(startFen, before);

		if (undefined === draft || (undefined !== step && !Number.isInteger(step))) {
			return undefined;
		}

		return { draft, candidates: this.candidates(draft, ChessRecord.endAt(before), step) };
	}

	private static candidates(
		draft: ChessReplayDraft,
		at: number,
		step: number | undefined,
	): Candidate[] {
		if (undefined === step) {
			return [{ at, cursor: draft.cursor }];
		}

		return Array.from({ length: Math.abs(step) }, (_, index) => {
			const plies = Math.abs(step) - index;

			return { at: at + plies, cursor: draft.cursor + Math.sign(step) * plies };
		});
	}

	private static walk(
		startFen: string,
		events: readonly ChessEvent[],
	): ChessReplayDraft | undefined {
		const draft = ChessReplayer.start(ChessFen.parse(startFen));

		return events.every((event) => this.follow(draft, event)) ? draft : undefined;
	}

	private static fits(
		opening: ChessReplayDraft,
		cursor: number,
		events: readonly ChessEvent[],
	): boolean {
		if (!ChessReplayer.isOnLine(opening, cursor)) {
			return false;
		}

		const draft = ChessReplayer.fork(opening, cursor);
		const restart = events.indexOf(RESTART);
		const checked = -1 === restart ? events : events.slice(0, restart);

		return checked.every((event) => this.follow(draft, event));
	}

	private static follow(draft: ChessReplayDraft, event: ChessEvent): boolean {
		if (HINT === event) {
			return true;
		}

		if (RESTART === event) {
			draft.cursor = Math.min(1, draft.positions.length - 1);

			return true;
		}

		return 'string' === typeof event
			? ChessReplayer.play(draft, event)
			: ChessReplayer.step(draft, event);
	}
}
