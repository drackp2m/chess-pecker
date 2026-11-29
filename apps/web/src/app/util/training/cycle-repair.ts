import {
	CycleItemRow,
	TrainingPuzzleRow,
} from '@app/repository/definition/training-schema.interface';
import { shuffle } from '@app/util/shuffle';

export interface CyclePlacement<T> {
	readonly item: T;
	readonly position: number;
}

export function planCycleRepair<T extends { readonly rating: number }>(
	unplaced: readonly T[],
	free: readonly number[],
): readonly CyclePlacement<T>[] {
	return pair(
		shuffle(unplaced).sort((one, other) => one.rating - other.rating),
		[...free].sort((one, other) => one - other),
	);
}

export function listFreePositions(expectedItems: number, items: readonly CycleItemRow[]): number[] {
	const taken = new Set(items.map((item) => item.position));

	return Array.from({ length: expectedItems }, (_unused, position) => position).filter(
		(position) => !taken.has(position),
	);
}

export function listUnplaced(
	set: readonly TrainingPuzzleRow[],
	items: readonly CycleItemRow[],
): readonly TrainingPuzzleRow[] {
	const placed = new Set(items.map((item) => item.trainingPuzzleUuid));

	return set.filter((trainingPuzzle) => !placed.has(trainingPuzzle.uuid));
}

function pair<T>(items: readonly T[], positions: readonly number[]): CyclePlacement<T>[] {
	const placements: CyclePlacement<T>[] = [];

	for (const [index, position] of positions.entries()) {
		const item = items[index];

		if (undefined === item) {
			break;
		}

		placements.push({ item, position });
	}

	return placements;
}
