import type { PuzzleAttemptClosure, PuzzleAttemptKind } from '@chesspecker/api-definitions';
import { PieceColor } from '@chesspecker/chess';
import { DBSchema } from 'idb';

import { PuzzleClosure, PuzzleEvent, PuzzleExploration } from '@app/definition/puzzle.type';
import { LocalRecord } from '@app/repository/definition/local-record.interface';

/** A finished exercise: an exact mirror of `puzzle_attempt`, and append-only as there. */
export interface AttemptRow extends LocalRecord {
	readonly uuid: string;
	readonly trainingUuid: string;
	readonly kind: PuzzleAttemptKind;
	readonly roundUuid?: string;
	readonly cycleUuid?: string;
	readonly ordinal?: number;
	readonly puzzleUuid: string;
	readonly lichessId: string;
	readonly durationMs: number;
	/** Everything that happened outside free play, in order. */
	readonly record: readonly PuzzleEvent[];
	/** Every visit to free play, anchored to how far the main line had walked. */
	readonly explorations: readonly PuzzleExploration[];
	readonly solved: boolean;
	/** How the exercise ended. A row here is closed by definition. */
	readonly closure: PuzzleAttemptClosure;
	readonly hintUsed: boolean;
	readonly mistakeCount: number;
}

export interface AttemptSchema extends DBSchema {
	attempt: {
		key: string;
		value: AttemptRow;
		indexes: {
			trainingUuid: string;
			'cycleUuid-ordinal': [string, number];
			'roundUuid-ordinal': [string, number];
			updatedAt: Date;
			clientRef: string;
			pendingSince: Date;
			rejectedAt: Date;
		};
	};
}

export interface AttemptRowV33 extends Omit<AttemptRow, 'explorations' | 'ordinal'> {
	readonly position?: number;
	readonly freePlayRuns: readonly PuzzleExploration[];
}

export interface AttemptSchemaV33 extends DBSchema {
	attempt: {
		key: string;
		value: AttemptRowV33;
		indexes: {
			trainingUuid: string;
			'cycleUuid-position': [string, number];
			'roundUuid-position': [string, number];
			updatedAt: Date;
			clientRef: string;
			pendingSince: Date;
			rejectedAt: Date;
		};
	};
}

export interface AttemptSchemaV27 extends DBSchema {
	attempt: {
		key: string;
		value: AttemptRowV33;
		indexes: {
			trainingUuid: string;
			'cycleUuid-position': [string, number];
			'roundUuid-puzzleUuid': [string, string];
			updatedAt: Date;
			clientRef: string;
			pendingSince: Date;
			rejectedAt: Date;
		};
	};
}

export interface AttemptRowV26 extends Omit<AttemptRowV33, 'cycleUuid'> {
	readonly cycleItemUuid?: string;
}

export interface AttemptSchemaV26 extends DBSchema {
	attempt: {
		key: string;
		value: AttemptRowV26;
		indexes: {
			trainingUuid: string;
			cycleItemUuid: string;
			'roundUuid-puzzleUuid': [string, string];
			updatedAt: Date;
			clientRef: string;
			pendingSince: Date;
			rejectedAt: Date;
		};
	};
}

export interface AttemptRowV14 extends LocalRecord {
	readonly uuid: string;
	readonly trainingUuid: string;
	readonly kind: PuzzleAttemptKind;
	readonly slotId: string;
	readonly roundUuid?: string;
	readonly cycleItemUuid?: string;
	readonly position?: number;
	readonly puzzleUuid: string;
	readonly lichessId: string;
	readonly startedAt?: Date;
	readonly durationMs: number;
	readonly record: readonly PuzzleEvent[];
	readonly explorations: readonly PuzzleExploration[];
	readonly solved?: boolean;
	readonly closure: PuzzleClosure;
	readonly hintUsed: boolean;
	readonly mistakeCount: number;
}

export interface AttemptSchemaV14 extends DBSchema {
	attempt: {
		key: string;
		value: AttemptRowV14;
		indexes: {
			slotId: string;
			trainingUuid: string;
		};
	};
}

export interface AttemptRowV5 extends LocalRecord {
	readonly uuid: string;
	readonly trainingUuid: string;
	readonly kind: PuzzleAttemptKind;
	readonly slotId: string;
	readonly roundUuid?: string;
	readonly cycleItemUuid?: string;
	readonly puzzleUuid: string;
	readonly lichessId: string;
	readonly startedAt?: Date;
	readonly durationMs: number;
	readonly record: readonly PuzzleEvent[];
	readonly explorations: readonly PuzzleExploration[];
	readonly orientation?: PieceColor;
	readonly solved?: boolean;
}

export interface AttemptSchemaV5 extends DBSchema {
	attempt: {
		key: string;
		value: AttemptRowV5;
		indexes: {
			slotId: string;
			trainingUuid: string;
		};
	};
}

export interface AttemptRowV4 extends LocalRecord {
	readonly uuid: string;
	readonly trainingUuid: string;
	readonly kind: PuzzleAttemptKind;
	readonly slotId: string;
	readonly roundUuid?: string;
	readonly cycleItemUuid?: string;
	readonly puzzleUuid: string;
	readonly lichessId: string;
	readonly startedAt?: Date;
	readonly durationMs: number;
	readonly movesPlayed: number;
	readonly solved?: boolean;
}

export interface AttemptSchemaV4 extends DBSchema {
	attempt: {
		key: string;
		value: AttemptRowV4;
		indexes: {
			slotId: string;
			trainingUuid: string;
		};
	};
}

export interface AttemptRowV3 extends LocalRecord {
	readonly uuid: string;
	readonly setId: string;
	readonly cycleId: string;
	readonly lichessId: string;
	readonly startedAt: Date;
	readonly durationMs: number;
	readonly movesPlayed: number;
	readonly solved?: boolean;
}

export interface AttemptSchemaV3 extends DBSchema {
	attempt: {
		key: string;
		value: AttemptRowV3;
		indexes: {
			cycleId: string;
			'lichessId-cycleId': [string, string];
		};
	};
}
