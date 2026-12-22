import { TrainingCalibrationRound } from '../../training/training-calibration-round.entity';
import { TrainingCycle } from '../../training/training-cycle.entity';

export interface SyncRoundSlot {
	readonly round: TrainingCalibrationRound;
	readonly ordinal: number;
}

export interface SyncCycleSlot {
	readonly cycle: TrainingCycle;
	readonly ordinal: number;
}

export type SyncAttemptSlot = SyncRoundSlot | SyncCycleSlot;
