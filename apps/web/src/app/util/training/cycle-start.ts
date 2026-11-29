import { TrainingPolicy } from '@app/definition/training-policy.constant';
import {
	CalibrationRoundRow,
	TrainingCycleRow,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';
import { expectedCycleItems } from '@app/util/training/whole-cycle';

export function assertCanSelectSet(
	training: TrainingRow | undefined,
	setSize: number,
	accepted: CalibrationRoundRow | undefined,
): asserts accepted is CalibrationRoundRow {
	if ('planning' !== training?.status) {
		throw new Error('The calibration is not finished');
	}

	if (0 < setSize) {
		throw new Error('The set is already selected');
	}

	if (undefined === accepted) {
		throw new Error('There is no calibrated rating');
	}
}

export function assertCanStartCycle(
	training: TrainingRow | undefined,
	cycles: readonly TrainingCycleRow[],
	hasGoal: boolean,
): asserts training is TrainingRow {
	if (undefined === training || !['planning', 'running'].includes(training.status)) {
		throw new Error('The training is not ready for cycles');
	}

	if (cycles.some((cycle) => 'running' === cycle.status)) {
		throw new Error('A cycle is already in progress');
	}

	if (TrainingPolicy.maxCycles <= cycles.length) {
		throw new Error('The training reached its last cycle');
	}

	if (0 === cycles.length && !hasGoal) {
		throw new Error('A goal is required before the first cycle');
	}
}

export function assertSetReplicated(last: TrainingCycleRow | undefined, setSize: number): void {
	if (0 === setSize) {
		throw new Error('The set is empty');
	}

	const previous = undefined === last ? undefined : expectedCycleItems(last, setSize);

	if (undefined !== previous && previous !== setSize) {
		throw new Error('The set is not fully replicated on this device');
	}
}
