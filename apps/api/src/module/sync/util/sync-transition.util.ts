import { CalibrationRoundOutcome } from '../../training/definition/calibration-round-outcome.enum';
import { TrainingCycleStatus } from '../../training/definition/training-cycle-status.enum';
import { TrainingStatus } from '../../training/definition/training-status.enum';

export type SyncTransition = 'forward' | 'still' | 'clash';

export type SyncSteps<S extends string> = Readonly<Record<S, number>>;

export const TRAINING_STEPS: SyncSteps<TrainingStatus> = {
	[TrainingStatus.Calibrating]: 0,
	[TrainingStatus.Planning]: 1,
	[TrainingStatus.Running]: 2,
	[TrainingStatus.Finished]: 3,
	[TrainingStatus.Cancelled]: 3,
};

export const ROUND_STEPS: SyncSteps<CalibrationRoundOutcome> = {
	[CalibrationRoundOutcome.Pending]: 0,
	[CalibrationRoundOutcome.Raise]: 1,
	[CalibrationRoundOutcome.Lower]: 1,
	[CalibrationRoundOutcome.Accept]: 1,
};

export const CYCLE_STEPS: SyncSteps<TrainingCycleStatus> = {
	[TrainingCycleStatus.Running]: 0,
	[TrainingCycleStatus.Finished]: 1,
	[TrainingCycleStatus.Cancelled]: 1,
};

export function syncTransition<S extends string>(
	steps: SyncSteps<S>,
	stored: S,
	incoming: S,
): SyncTransition {
	if (stored === incoming) {
		return 'still';
	}

	if (steps[stored] === steps[incoming]) {
		return 'clash';
	}

	return steps[stored] < steps[incoming] ? 'forward' : 'still';
}
