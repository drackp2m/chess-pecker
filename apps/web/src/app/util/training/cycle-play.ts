import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { TrainingCycleRow } from '@app/repository/definition/training-schema.interface';

export function findUnplayedOrdinal(
	cycle: TrainingCycleRow,
	attempts: readonly AttemptRow[],
): number | undefined {
	const played = new Set(
		attempts.flatMap((attempt) =>
			cycle.uuid === attempt.cycleUuid && undefined !== attempt.ordinal ? [attempt.ordinal] : [],
		),
	);
	const ordinal = cycle.order.findIndex((_lichessId, index) => !played.has(index));

	return -1 === ordinal ? undefined : ordinal;
}

export function isCyclePlayed(cycle: TrainingCycleRow, attempts: readonly AttemptRow[]): boolean {
	return undefined === findUnplayedOrdinal(cycle, attempts);
}
