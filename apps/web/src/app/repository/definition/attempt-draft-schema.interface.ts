import type { PuzzleAttemptKind } from '@chesspecker/api-definitions';
import { DBSchema } from 'idb';

import { PuzzleEvent, PuzzleExploration } from '@app/definition/puzzle.type';

/** The half-finished exercise: it lives only here, never uploads, and goes on sealing. */
export interface AttemptDraftRow {
	readonly slotId: string;
	/** The one the attempt will carry once sealed. */
	readonly uuid: string;
	readonly trainingUuid: string;
	readonly kind: PuzzleAttemptKind;
	readonly roundUuid?: string;
	readonly cycleUuid?: string;
	readonly ordinal?: number;
	readonly puzzleUuid: string;
	readonly lichessId: string;
	readonly durationMs: number;
	readonly record: readonly PuzzleEvent[];
	readonly explorations: readonly PuzzleExploration[];
	/** There may still be no verdict. */
	readonly solved?: boolean;
	readonly hintUsed: boolean;
	readonly mistakeCount: number;
	readonly createdAt: Date;
	readonly updatedAt: Date;
}

export interface AttemptDraftSchema extends DBSchema {
	attemptDraft: {
		key: string;
		value: AttemptDraftRow;
	};
}

export interface AttemptDraftRowV33 extends Omit<AttemptDraftRow, 'explorations' | 'ordinal'> {
	readonly position?: number;
	readonly freePlayRuns: readonly PuzzleExploration[];
}

export interface AttemptDraftSchemaV33 extends DBSchema {
	attemptDraft: {
		key: string;
		value: AttemptDraftRowV33;
	};
}

export interface AttemptDraftRowV26 extends Omit<AttemptDraftRowV33, 'cycleUuid'> {
	readonly cycleItemUuid?: string;
}

export interface AttemptDraftSchemaV26 extends DBSchema {
	attemptDraft: {
		key: string;
		value: AttemptDraftRowV26;
	};
}
