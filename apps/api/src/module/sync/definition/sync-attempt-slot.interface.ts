import { TrainingCalibrationRound } from '../../training/training-calibration-round.entity';
import { TrainingCycle } from '../../training/training-cycle.entity';

export interface SyncRoundSlot {
	readonly round: TrainingCalibrationRound;
	readonly position: number;
}

export interface SyncCycleSlot {
	readonly cycle: TrainingCycle;
	readonly position: number;
}

export type SyncAttemptSlot = SyncRoundSlot | SyncCycleSlot;
