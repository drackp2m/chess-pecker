/** The phase the training is in, not to be confused with the solving cycle. */
export enum TrainingStatus {
	Calibrating = 'calibrating',
	Planning = 'planning',
	Running = 'running',
	Finished = 'finished',
	Cancelled = 'cancelled',
}

export const ACTIVE_TRAINING_STATUSES: readonly TrainingStatus[] = [
	TrainingStatus.Calibrating,
	TrainingStatus.Planning,
	TrainingStatus.Running,
];
