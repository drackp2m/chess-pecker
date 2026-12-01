import { Injectable, inject } from '@angular/core';
import type {
	PushTrainingResult,
	SyncEntity,
	SyncTrainingTree,
	SyncTreeRow,
} from '@chesspecker/api-definitions';
import { StoreNames } from 'idb';

import { SyncDiscard } from '@app/definition/sync-discard.type';
import { TREE_SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { TrainingRow } from '@app/repository/definition/training-schema.interface';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { CachePuzzlesUseCase } from '@app/use-case/cache-puzzles.use-case';
import { RekeyUseCase } from '@app/use-case/sync/rekey.use-case';
import {
	DISCARD_STORES,
	discardPendingTree,
	dropOrphanDrafts,
	dropTree,
} from '@app/util/sync/discard-pending';
import { PullTransaction, absorbRow, absorbRows } from '@app/util/sync/pull-writer';
import { activeRivals, lacksLists, takesPendingSlot } from '@app/util/sync/slot-clash';
import { TrainingTreeMapper } from '@app/util/sync/training-tree-mapper';

type Remap = PushTrainingResult['uuids'];

export type TreeDiscard = 'on-clash' | 'always';

export interface TreePull {
	readonly rows: number;
	readonly discarded: readonly SyncDiscard[];
}

const TREE_STORES: StoreNames<AppSchema>[] = [...TREE_SYNC_ENTITIES];

@Injectable({
	providedIn: 'root',
})
export class PullTrainingTreeUseCase {
	private readonly apiSdk = inject(ApiSdkService);
	private readonly repository = inject(LocalDataRepository);
	private readonly cachePuzzlesUseCase = inject(CachePuzzlesUseCase);
	private readonly rekey = inject(RekeyUseCase);

	async execute(
		trainingUuid: string,
		since?: string,
		discard: TreeDiscard = 'on-clash',
	): Promise<TreePull> {
		const tree = await this.fetch(trainingUuid, since);

		if (undefined === since) {
			return this.write(tree, discard, true);
		}

		if ((await this.clashes(tree, discard)) || (await this.lacks(tree))) {
			return this.write(await this.fetch(trainingUuid), discard, true);
		}

		return this.write(tree, discard, false);
	}

	private async fetch(trainingUuid: string, since?: string): Promise<SyncTrainingTree> {
		const tree = await this.apiSdk.GET.sync('/training/:uuid', {
			path: { uuid: trainingUuid },
			query: undefined === since ? {} : { since },
			cancellable: false,
		});

		await this.cachePuzzlesUseCase.execute(tree.puzzles);
		await this.rekey.execute(await this.localTrainingUuid(tree), toRemap(tree));

		return tree;
	}

	private async clashes(tree: SyncTrainingTree, discard: TreeDiscard): Promise<boolean> {
		if ('always' === discard) {
			return true;
		}

		return this.repository.transaction(TREE_STORES, 'readonly', (transaction) =>
			takesPendingSlot(transaction, tree),
		);
	}

	private async lacks(tree: SyncTrainingTree): Promise<boolean> {
		return this.repository.transaction(TREE_STORES, 'readonly', (transaction) =>
			lacksLists(transaction, tree),
		);
	}

	private async write(
		tree: SyncTrainingTree,
		discard: TreeDiscard,
		isWhole: boolean,
	): Promise<TreePull> {
		const uuid = tree.training.uuid;

		return this.repository.transaction(DISCARD_STORES, 'readwrite', async (transaction) => {
			const clash = 'always' === discard || (await takesPendingSlot(transaction, tree));

			if (clash) {
				await discardPendingTree(transaction, uuid);
			}

			const rivals = await activeRivals(transaction, tree);

			for (const rival of rivals) {
				await dropTree(transaction, rival.uuid);
			}

			const rows = await this.absorb(transaction, tree, isWhole);

			if (clash) {
				await dropOrphanDrafts(transaction, uuid);
			}

			return {
				rows,
				discarded: [...rivals.map(toDiscard), ...(clash ? [treeDiscard(tree)] : [])],
			};
		});
	}

	private async localTrainingUuid(tree: SyncTrainingTree): Promise<string> {
		const clientRef = tree.training.clientRef ?? undefined;

		if (undefined === clientRef) {
			return tree.training.uuid;
		}

		const stored = await this.repository.find('training', clientRef);

		return undefined === stored ? tree.training.uuid : clientRef;
	}

	private async absorb(
		transaction: PullTransaction,
		tree: SyncTrainingTree,
		isWhole: boolean,
	): Promise<number> {
		const uuid = tree.training.uuid;
		const stored = isWhole ? undefined : await transaction.table('training').find(uuid);
		let written = await absorbRow(
			transaction,
			'training',
			TrainingTreeMapper.toTrainingRow(tree.training, stored?.set),
		);

		written += await absorbRows(
			transaction,
			'trainingGoal',
			tree.goals.map((node) => TrainingTreeMapper.toGoalRow(uuid, node)),
		);
		written += await this.absorbRounds(transaction, tree);
		written += await this.absorbCycles(transaction, tree, isWhole);

		return written;
	}

	private async absorbRounds(
		transaction: PullTransaction,
		tree: SyncTrainingTree,
	): Promise<number> {
		let written = 0;

		for (const node of tree.rounds) {
			written += await absorbRow(
				transaction,
				'calibrationRound',
				TrainingTreeMapper.toRoundRow(tree.training.uuid, node),
			);
			written += await absorbRows(
				transaction,
				'calibrationPuzzle',
				node.puzzles.map((dealt) => TrainingTreeMapper.toDealtRow(node.uuid, dealt)),
			);
		}

		return written;
	}

	private async absorbCycles(
		transaction: PullTransaction,
		tree: SyncTrainingTree,
		isWhole: boolean,
	): Promise<number> {
		const cycles = transaction.table('cycle');
		let written = 0;

		for (const node of tree.cycles) {
			const stored = isWhole ? undefined : await cycles.find(node.uuid);

			written += await absorbRow(
				transaction,
				'cycle',
				TrainingTreeMapper.toCycleRow(tree.training.uuid, node, stored?.order),
			);
		}

		return written;
	}
}

function toDiscard(training: TrainingRow): SyncDiscard {
	return { trainingUuid: training.uuid, startedAt: training.createdAt };
}

function treeDiscard(tree: SyncTrainingTree): SyncDiscard {
	return { trainingUuid: tree.training.uuid, startedAt: new Date(tree.training.createdAt) };
}

function toRemap(tree: SyncTrainingTree): Remap {
	const remap: Remap = {
		training: {},
		trainingGoal: {},
		calibrationRound: {},
		calibrationPuzzle: {},
		cycle: {},
		attempt: {},
	};

	claim(remap, 'training', [tree.training]);
	claim(remap, 'trainingGoal', tree.goals);
	claim(remap, 'calibrationRound', tree.rounds);
	claim(remap, 'cycle', tree.cycles);

	for (const round of tree.rounds) {
		claim(remap, 'calibrationPuzzle', round.puzzles);
	}

	return remap;
}

function claim(remap: Remap, entity: SyncEntity, nodes: readonly SyncTreeRow[]): void {
	for (const node of nodes) {
		const clientRef = node.clientRef ?? undefined;

		if (undefined !== clientRef) {
			remap[entity][clientRef] = node.uuid;
		}
	}
}
