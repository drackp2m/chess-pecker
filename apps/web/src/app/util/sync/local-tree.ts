import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import {
	CalibrationPuzzleRow,
	CalibrationRoundRow,
	TrainingCycleRow,
	TrainingGoalRow,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';
import { RepositoryTransaction, TransactionMode } from '@app/repository/generic.repository';

export interface LocalRound {
	readonly row: CalibrationRoundRow;
	readonly dealt: readonly CalibrationPuzzleRow[];
	readonly attempts: readonly AttemptRow[];
}

export interface LocalCycle {
	readonly row: TrainingCycleRow;
	readonly attempts: readonly AttemptRow[];
}

export interface LocalTree {
	readonly training: TrainingRow;
	readonly goals: readonly TrainingGoalRow[];
	readonly rounds: readonly LocalRound[];
	readonly cycles: readonly LocalCycle[];
}

type TreeTransaction<M extends TransactionMode> = RepositoryTransaction<AppSchema, M>;

interface PlacedAttempts {
	readonly byRound: ReadonlyMap<string, AttemptRow[]>;
	readonly byCycle: ReadonlyMap<string, AttemptRow[]>;
}

export async function readLocalTree<M extends TransactionMode>(
	transaction: TreeTransaction<M>,
	trainingUuid: string,
): Promise<LocalTree | undefined> {
	const training = await transaction.table('training').find(trainingUuid);

	if (undefined === training) {
		return undefined;
	}

	const goals = await transaction.table('trainingGoal').listBy('trainingUuid', trainingUuid);
	const rounds = await transaction.table('calibrationRound').listBy('trainingUuid', trainingUuid);
	const cycles = await transaction.table('cycle').listBy('trainingUuid', trainingUuid);
	const placed = placeAttempts(
		await transaction.table('attempt').listBy('trainingUuid', trainingUuid),
	);

	return {
		training,
		goals: goals.toSorted((left, right) => left.createdAt.getTime() - right.createdAt.getTime()),
		rounds: await readRounds(transaction, rounds.toSorted(byIndex), placed.byRound),
		cycles: cycles.toSorted(byIndex).map((row) => ({
			row,
			attempts: (placed.byCycle.get(row.uuid) ?? []).toSorted(byPosition),
		})),
	};
}

async function readRounds<M extends TransactionMode>(
	transaction: TreeTransaction<M>,
	rounds: readonly CalibrationRoundRow[],
	byRound: ReadonlyMap<string, AttemptRow[]>,
): Promise<LocalRound[]> {
	const local: LocalRound[] = [];

	for (const row of rounds) {
		const dealt = await transaction.table('calibrationPuzzle').listBy('roundUuid', row.uuid);
		const positions = new Map(dealt.map((entry) => [entry.lichessId, entry.position]));
		const attempts = byRound.get(row.uuid) ?? [];

		local.push({
			row,
			dealt: dealt.toSorted(byPosition),
			attempts: attempts.toSorted(byDealtPosition(positions)),
		});
	}

	return local;
}

function placeAttempts(attempts: readonly AttemptRow[]): PlacedAttempts {
	const byRound = new Map<string, AttemptRow[]>();
	const byCycle = new Map<string, AttemptRow[]>();

	for (const row of attempts) {
		if (undefined !== row.roundUuid) {
			collect(byRound, row.roundUuid, row);
		} else if (undefined !== row.cycleUuid && undefined !== row.position) {
			collect(byCycle, row.cycleUuid, row);
		}
	}

	return { byRound, byCycle };
}

function collect(groups: Map<string, AttemptRow[]>, key: string, row: AttemptRow): void {
	const group = groups.get(key);

	if (undefined === group) {
		groups.set(key, [row]);
	} else {
		group.push(row);
	}
}

function byDealtPosition(
	positions: ReadonlyMap<string, number>,
): (left: AttemptRow, right: AttemptRow) => number {
	const placeOf = (row: AttemptRow): number => positions.get(row.lichessId) ?? positions.size;

	return (left, right) => {
		const byPlace = placeOf(left) - placeOf(right);

		return 0 !== byPlace ? byPlace : left.createdAt.getTime() - right.createdAt.getTime();
	};
}

function byIndex(left: { index: number }, right: { index: number }): number {
	return left.index - right.index;
}

function byPosition(left: { position?: number }, right: { position?: number }): number {
	return (left.position ?? 0) - (right.position ?? 0);
}
