import type {
	TrainingFinishedReason,
	TrainingProgress,
	TrainingStatus,
} from '@chesspecker/api-definitions';

import { TrainingPolicy } from '@app/definition/training-policy.constant';
import { TrainingRow } from '@app/repository/definition/training-schema.interface';
import { touch } from '@app/util/sync/local-record';

const ACTIVE_STATUSES: readonly TrainingStatus[] = ['calibrating', 'planning', 'running'];

export function isActiveTraining(training: TrainingRow): boolean {
	return ACTIVE_STATUSES.includes(training.status);
}

export function toFinishedTraining(
	training: TrainingRow,
	status: TrainingStatus,
	finishedReason: TrainingFinishedReason,
	now = new Date(),
): TrainingRow {
	if ('finished' === training.status || 'cancelled' === training.status) {
		throw new Error('The training is already finished');
	}

	return touch({ ...training, status, finishedReason, finishedAt: now }, now);
}

export function resolveFinishReason(progress: TrainingProgress): TrainingFinishedReason {
	const completed = progress.cycles.filter(
		(cycle) => 0 < cycle.total && cycle.attempted === cycle.total,
	);

	if (completed.length < progress.cycles.length) {
		throw new Error('A cycle is still in progress');
	}

	if (completed.length < TrainingPolicy.minCycles) {
		throw new Error('The training has not run enough cycles yet');
	}

	return progress.suggestFinish ? 'plateau' : 'completed';
}
