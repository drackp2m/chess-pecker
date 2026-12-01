import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { TrainingCycleRow } from '@app/repository/definition/training-schema.interface';

export function findUnplayedPosition(
	cycle: TrainingCycleRow,
	attempts: readonly AttemptRow[],
): number | undefined {
	const played = new Set(
		attempts.flatMap((attempt) =>
			cycle.uuid === attempt.cycleUuid && undefined !== attempt.position ? [attempt.position] : [],
		),
	);
	const position = cycle.order.findIndex((_lichessId, index) => !played.has(index));

	return -1 === position ? undefined : position;
}

export function isCyclePlayed(cycle: TrainingCycleRow, attempts: readonly AttemptRow[]): boolean {
	return undefined === findUnplayedPosition(cycle, attempts);
}
