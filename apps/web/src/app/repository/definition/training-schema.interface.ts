import type {
	CalibrationRoundKind,
	CalibrationRoundOutcome,
	TrainingCycleStatus,
	TrainingFinishedReason,
	TrainingStatus,
} from '@chesspecker/api-definitions';
import { DBSchema } from 'idb';

import { LocalRecord } from '@app/repository/definition/local-record.interface';

export interface TrainingRow extends LocalRecord {
	readonly uuid: string;
	readonly status: TrainingStatus;
	readonly finishedReason?: TrainingFinishedReason;
	readonly finishedAt?: Date;
	readonly set?: readonly string[];
}

export interface TrainingGoalRow extends LocalRecord {
	readonly uuid: string;
	readonly trainingUuid: string;
	readonly puzzlesPerDay?: number;
	readonly endDate?: string;
}

export interface CalibrationRoundRow extends LocalRecord {
	readonly uuid: string;
	readonly trainingUuid: string;
	readonly index: number;
	readonly kind: CalibrationRoundKind;
	readonly rating: number;
	readonly outcome: CalibrationRoundOutcome;
	readonly dealt: readonly string[];
}

export type CalibrationRoundRowV27 = Omit<CalibrationRoundRow, 'dealt'>;

export interface CalibrationPuzzleRowV27 extends LocalRecord {
	readonly uuid: string;
	readonly roundUuid: string;
	readonly lichessId: string;
	readonly position: number;
}

export interface TrainingCycleRow extends LocalRecord {
	readonly uuid: string;
	readonly trainingUuid: string;
	readonly index: number;
	readonly status: TrainingCycleStatus;
	readonly order: readonly string[];
}

export interface TrainingPuzzleRowV26 extends LocalRecord {
	readonly uuid: string;
	readonly trainingUuid: string;
	readonly lichessId: string;
	readonly rating: number;
}

export interface TrainingCycleRowV26 extends LocalRecord {
	readonly uuid: string;
	readonly trainingUuid: string;
	readonly index: number;
	readonly status: TrainingCycleStatus;
	readonly expectedItems?: number;
}

export interface CycleItemRowV26 extends LocalRecord {
	readonly uuid: string;
	readonly cycleUuid: string;
	readonly trainingPuzzleUuid: string;
	readonly lichessId: string;
	readonly position: number;
}

export interface TrainingSchema extends DBSchema {
	training: {
		key: string;
		value: TrainingRow;
		indexes: { status: string; clientRef: string; pendingSince: Date; rejectedAt: Date };
	};
	trainingGoal: {
		key: string;
		value: TrainingGoalRow;
		indexes: { trainingUuid: string; clientRef: string; pendingSince: Date; rejectedAt: Date };
	};
	calibrationRound: {
		key: string;
		value: CalibrationRoundRow;
		indexes: { trainingUuid: string; clientRef: string; pendingSince: Date; rejectedAt: Date };
	};
	cycle: {
		key: string;
		value: TrainingCycleRow;
		indexes: { trainingUuid: string; clientRef: string; pendingSince: Date; rejectedAt: Date };
	};
}

export interface TrainingSchemaV27 extends DBSchema {
	training: {
		key: string;
		value: TrainingRow;
		indexes: { status: string; clientRef: string; pendingSince: Date; rejectedAt: Date };
	};
	trainingGoal: {
		key: string;
		value: TrainingGoalRow;
		indexes: { trainingUuid: string; clientRef: string; pendingSince: Date; rejectedAt: Date };
	};
	calibrationRound: {
		key: string;
		value: CalibrationRoundRowV27;
		indexes: { trainingUuid: string; clientRef: string; pendingSince: Date; rejectedAt: Date };
	};
	calibrationPuzzle: {
		key: string;
		value: CalibrationPuzzleRowV27;
		indexes: { roundUuid: string; clientRef: string; pendingSince: Date; rejectedAt: Date };
	};
	cycle: {
		key: string;
		value: TrainingCycleRow;
		indexes: { trainingUuid: string; clientRef: string; pendingSince: Date; rejectedAt: Date };
	};
}

export interface TrainingSchemaV26 extends DBSchema {
	training: {
		key: string;
		value: TrainingRow;
		indexes: { status: string; clientRef: string; pendingSince: Date; rejectedAt: Date };
	};
	trainingGoal: {
		key: string;
		value: TrainingGoalRow;
		indexes: { trainingUuid: string; clientRef: string; pendingSince: Date; rejectedAt: Date };
	};
	calibrationRound: {
		key: string;
		value: CalibrationRoundRowV27;
		indexes: { trainingUuid: string; clientRef: string; pendingSince: Date; rejectedAt: Date };
	};
	calibrationPuzzle: {
		key: string;
		value: CalibrationPuzzleRowV27;
		indexes: { roundUuid: string; clientRef: string; pendingSince: Date; rejectedAt: Date };
	};
	trainingPuzzle: {
		key: string;
		value: TrainingPuzzleRowV26;
		indexes: { trainingUuid: string; clientRef: string; pendingSince: Date; rejectedAt: Date };
	};
	cycle: {
		key: string;
		value: TrainingCycleRowV26;
		indexes: { trainingUuid: string; clientRef: string; pendingSince: Date; rejectedAt: Date };
	};
	cycleItem: {
		key: string;
		value: CycleItemRowV26;
		indexes: { cycleUuid: string; clientRef: string; pendingSince: Date; rejectedAt: Date };
	};
}
