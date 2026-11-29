import type { PuzzleAttemptClosure, PuzzleAttemptKind } from '@chesspecker/api-definitions';

import { PuzzleRecord } from '@app/definition/puzzle.type';

export interface AttemptIdentity {
	readonly trainingUuid: string;
	readonly kind: PuzzleAttemptKind;
	readonly puzzleUuid: string;
	readonly lichessId: string;
	readonly roundUuid?: string;
	readonly cycleItemUuid?: string;
}

export interface AttemptDraft {
	readonly uuid: string;
	readonly identity: AttemptIdentity;
	readonly createdAt: Date;
	/** Its place in the cycle, so the row can name it without the plan in front of it. */
	readonly position?: number;
}

export interface AttemptProgress extends PuzzleRecord {
	readonly durationMs: number;
	readonly updatedAt: Date;
	readonly hintUsed: boolean;
	readonly mistakeCount: number;
	readonly solved?: boolean;
}

export interface AttemptOutcome extends AttemptProgress {
	readonly closure: PuzzleAttemptClosure;
	readonly solved: boolean;
}
