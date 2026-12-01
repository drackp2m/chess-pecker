import type {
	SyncTrainingTree,
	SyncTreeCycleNode,
	SyncTreeRoundNode,
	SyncTreeTrainingNode,
} from '@chesspecker/api-definitions';

import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { LocalRecord } from '@app/repository/definition/local-record.interface';
import {
	TrainingCycleRow,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';
import { RepositoryTransaction, TransactionMode } from '@app/repository/generic.repository';
import { TrainingTreeMapper } from '@app/util/sync/training-tree-mapper';
import { sameMembers, sameOrder } from '@app/util/training/lichess-list';
import { isActiveTraining } from '@app/util/training/training-status';

type SlotTransaction<M extends TransactionMode> = RepositoryTransaction<AppSchema, M>;

type Slotted<K extends string> = { readonly uuid: string } & Readonly<Record<K, string | number>>;

export async function takesPendingSlot<M extends TransactionMode>(
	transaction: SlotTransaction<M>,
	tree: SyncTrainingTree,
): Promise<boolean> {
	const uuid = tree.training.uuid;
	const training = await transaction.table('training').find(uuid);
	const rounds = await transaction.table('calibrationRound').listBy('trainingUuid', uuid);
	const cycles = await transaction.table('cycle').listBy('trainingUuid', uuid);

	return (
		takesSet(training, tree.training) ||
		holdsAny(tree.rounds, rounds, 'index') ||
		holdsAny(tree.cycles, cycles, 'index') ||
		takesOrder(tree.cycles, cycles) ||
		(await takesDealt(transaction, tree.rounds))
	);
}

export async function lacksLists<M extends TransactionMode>(
	transaction: SlotTransaction<M>,
	tree: SyncTrainingTree,
): Promise<boolean> {
	const training = await transaction.table('training').find(tree.training.uuid);
	const cycles = tree.cycles.filter((node) => undefined === node.order);
	const needsSet = 0 < tree.cycles.length && undefined === tree.training.set;

	if (needsSet && undefined === training?.set) {
		return true;
	}

	for (const node of cycles) {
		if (undefined === (await transaction.table('cycle').find(node.uuid))) {
			return true;
		}
	}

	return false;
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

function takesSet(local: TrainingRow | undefined, node: SyncTreeTrainingNode): boolean {
	const set = node.set ?? undefined;

	return (
		undefined !== local?.pendingSince &&
		undefined !== local.set &&
		undefined !== set &&
		!sameMembers(local.set, set)
	);
}

function takesOrder(
	nodes: readonly SyncTreeCycleNode[],
	rows: readonly TrainingCycleRow[],
): boolean {
	const pending = new Map(
		rows.filter((row) => undefined !== row.pendingSince).map((row) => [row.uuid, row.order]),
	);

	return nodes.some((node) => {
		const order = pending.get(node.uuid);

		return undefined !== order && undefined !== node.order && !sameOrder(order, node.order);
	});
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
