import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { CycleItemRow } from '@app/repository/definition/training-schema.interface';

export function findUnplayedItem(
	items: readonly CycleItemRow[],
	attempts: readonly AttemptRow[],
): CycleItemRow | undefined {
	const played = new Set(attempts.map((attempt) => attempt.cycleItemUuid));

	return items.find((item) => !played.has(item.uuid));
}

export function isCyclePlayed(
	items: readonly CycleItemRow[],
	attempts: readonly AttemptRow[],
): boolean {
	return undefined === findUnplayedItem(items, attempts);
}
