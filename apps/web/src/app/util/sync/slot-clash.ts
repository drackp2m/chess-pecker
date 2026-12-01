import type {
	SyncTrainingTree,
	SyncTreeCycleNode,
	SyncTreeRoundNode,
} from '@chesspecker/api-definitions';

import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { LocalRecord } from '@app/repository/definition/local-record.interface';
import { TrainingRow } from '@app/repository/definition/training-schema.interface';
import { RepositoryTransaction, TransactionMode } from '@app/repository/generic.repository';
import { TrainingTreeMapper } from '@app/util/sync/training-tree-mapper';
import { isActiveTraining } from '@app/util/training/training-status';

type SlotTransaction<M extends TransactionMode> = RepositoryTransaction<AppSchema, M>;

type Slotted<K extends string> = { readonly uuid: string } & Readonly<Record<K, string | number>>;

export async function takesPendingSlot<M extends TransactionMode>(
	transaction: SlotTransaction<M>,
	tree: SyncTrainingTree,
): Promise<boolean> {
	const uuid = tree.training.uuid;
	const rounds = await transaction.table('calibrationRound').listBy('trainingUuid', uuid);
	const set = await transaction.table('trainingPuzzle').listBy('trainingUuid', uuid);
	const cycles = await transaction.table('cycle').listBy('trainingUuid', uuid);

	return (
		holdsAny(tree.rounds, rounds, 'index') ||
		holdsAny(tree.set, set, 'lichessId') ||
		holdsAny(tree.cycles, cycles, 'index') ||
		(await takesDealt(transaction, tree.rounds)) ||
		(await takesItems(transaction, tree.cycles))
	);
}

export async function activeRivals<M extends TransactionMode>(
	transaction: SlotTransaction<M>,
	tree: SyncTrainingTree,
): Promise<TrainingRow[]> {
	const local = await transaction.table('training').find(tree.training.uuid);
	const kept =
		undefined === local?.pendingSince ? TrainingTreeMapper.toTrainingRow(tree.training) : local;

	if (!isActiveTraining(kept)) {
		return [];
	}

	const trainings = await transaction.table('training').list();

	return trainings.filter(
		(row) => row.uuid !== tree.training.uuid && undefined === row.syncedAt && isActiveTraining(row),
	);
}

async function takesDealt<M extends TransactionMode>(
	transaction: SlotTransaction<M>,
	rounds: readonly SyncTreeRoundNode[],
): Promise<boolean> {
	for (const round of rounds) {
		const dealt = await transaction.table('calibrationPuzzle').listBy('roundUuid', round.uuid);

		if (holdsAny(round.puzzles, dealt, 'position') || holdsAny(round.puzzles, dealt, 'lichessId')) {
			return true;
		}
	}

	return false;
}

async function takesItems<M extends TransactionMode>(
	transaction: SlotTransaction<M>,
	cycles: readonly SyncTreeCycleNode[],
): Promise<boolean> {
	for (const cycle of cycles) {
		const items = await transaction.table('cycleItem').listBy('cycleUuid', cycle.uuid);

		if (
			holdsAny(cycle.items, items, 'position') ||
			holdsAny(cycle.items, items, 'trainingPuzzleUuid')
		) {
			return true;
		}
	}

	return false;
}

function holdsAny<K extends string>(
	nodes: readonly Slotted<K>[],
	rows: readonly (Slotted<K> & LocalRecord)[],
	key: K,
): boolean {
	const held = new Map<string | number, string>();

	for (const row of rows) {
		if (undefined !== row.pendingSince) {
			held.set(row[key], row.uuid);
		}
	}

	return nodes.some((node) => {
		const holder = held.get(node[key]);

		return undefined !== holder && holder !== node.uuid;
	});
}
