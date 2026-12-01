import type { PushCycleItemNodeParsed, PushCycleNodeParsed } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { TrainingCycleStatus } from '../../training/definition/training-cycle-status.enum';
import { PuzzleAttempt } from '../../training/puzzle-attempt.entity';
import { TrainingCycleItem } from '../../training/training-cycle-item.entity';
import { TrainingCycle } from '../../training/training-cycle.entity';
import { TrainingPuzzle } from '../../training/training-puzzle.entity';
import { Training } from '../../training/training.entity';
import { ApplySyncTimestampsUseCase } from '../../training/use-case/apply-sync-timestamps.use-case';
import { SyncClashException } from '../definition/sync-clash.exception';
import { SyncPushContext } from '../definition/sync-push-context.interface';
import { claimSyncRow, reuseSyncRow } from '../util/sync-node.util';
import { SyncSlot } from '../util/sync-slot-index';
import { CYCLE_STEPS, SyncTransition, syncTransition } from '../util/sync-transition.util';

import { PushSyncAttemptUseCase } from './push-sync-attempt.use-case';

/** The cycle branch: the cycles, the order they fixed, and what was played in each slot. */
@Injectable()
export class PushCycleBranchUseCase {
	constructor(
		@Inject(PushSyncAttemptUseCase)
		private readonly pushSyncAttemptUseCase: PushSyncAttemptUseCase,
		@Inject(ApplySyncTimestampsUseCase)
		private readonly applySyncTimestampsUseCase: ApplySyncTimestampsUseCase,
	) {}

	async execute(
		context: SyncPushContext,
		training: Training,
		nodes: PushCycleNodeParsed[],
		set: ReadonlyMap<string, TrainingPuzzle>,
	): Promise<void> {
		const setSize = new Set(set.values()).size;
		const ordered = [...nodes].sort((first, second) => first.index - second.index);

		for (const node of ordered) {
			const pushed = this.pushCycle(context, training, node, setSize);

			if (undefined === pushed) {
				continue;
			}

			for (const itemNode of node.items) {
				this.pushItem(context, training, pushed.row, itemNode, set);
			}

			if (pushed.closedHere) {
				await this.reopenIfUnfinished(context, pushed.row);
			}
		}
	}

	private pushCycle(
		context: SyncPushContext,
		training: Training,
		node: PushCycleNodeParsed,
		setSize: number,
	): PushedCycle | undefined {
		const existing = context.rows.cycle.find(node, 'cycle');

		if (undefined !== existing) {
			return this.reuseCycle(context, training, node, existing, setSize);
		}

		if (context.slots.hasRunningCycle() || !context.slots.claim(SyncSlot.cycle(node.index))) {
			throw new SyncClashException('cycle', node);
		}

		return this.claimCycle(context, training, node, setSize);
	}

	private claimCycle(
		context: SyncPushContext,
		training: Training,
		node: PushCycleNodeParsed,
		setSize: number,
	): PushedCycle {
		const cycle = this.applySyncTimestampsUseCase.execute(
			new TrainingCycle({
				training,
				index: node.index,
				status: node.status as TrainingCycleStatus,
				itemCount: Math.max(node.itemCount, setSize),
			}),
			node,
		);

		if ('running' === node.status) {
			context.slots.startCycle(cycle.uuid);
		}

		return {
			row: claimSyncRow(context, 'cycle', node, cycle),
			closedHere: 'finished' === node.status,
		};
	}

	private reuseCycle(
		context: SyncPushContext,
		training: Training,
		node: PushCycleNodeParsed,
		existing: TrainingCycle,
		setSize: number,
	): PushedCycle | undefined {
		const belongsHere = existing.training.uuid === training.uuid;
		const transition = syncTransition(
			CYCLE_STEPS,
			existing.status,
			node.status as TrainingCycleStatus,
		);

		if (belongsHere && 'clash' === transition) {
			throw new SyncClashException('cycle', node);
		}

		const reused = reuseSyncRow(context, 'cycle', node, existing, belongsHere, OTHER_TREE);

		if (undefined === reused) {
			return undefined;
		}

		if ('running' !== node.status) {
			context.slots.stopCycle(reused.uuid);
		}

		return { row: reused, closedHere: this.refreshCycle(reused, node, setSize, transition) };
	}

	/**
	 * A cycle uploads open and closes when the device says so. Returns whether this push is
	 * the one that finished it, which is the only claim the server checks afterwards.
	 */
	private refreshCycle(
		row: TrainingCycle,
		node: PushCycleNodeParsed,
		setSize: number,
		transition: SyncTransition,
	): boolean {
		row.itemCount = Math.max(row.itemCount, node.itemCount, setSize);

		if ('forward' !== transition) {
			return false;
		}

		row.status = node.status as TrainingCycleStatus;

		this.applySyncTimestampsUseCase.execute(row, node);

		return TrainingCycleStatus.Finished === row.status;
	}

	/**
	 * "Finished" is the one claim the server verifies, so it runs after the slots and behind a
	 * flush. A close that does not add up leaves the cycle open rather than refusing the row:
	 * either a slot is still missing up here, or one of them was never played.
	 */
	private async reopenIfUnfinished(context: SyncPushContext, row: TrainingCycle): Promise<void> {
		await context.entityManager.flush();

		const items = await context.entityManager.find(
			TrainingCycleItem,
			{ cycle: row.uuid },
			{ fields: ['uuid'] },
		);
		const attempts = await context.entityManager.find(
			PuzzleAttempt,
			{ cycleItem: { cycle: row.uuid } },
			{ fields: ['cycleItem'] },
		);
		const attempted = new Set(attempts.map((attempt) => attempt.cycleItem?.uuid));

		if (row.itemCount <= items.length && items.every((item) => attempted.has(item.uuid))) {
			return;
		}

		row.status = TrainingCycleStatus.Running;
	}

	private pushItem(
		context: SyncPushContext,
		training: Training,
		cycle: TrainingCycle,
		node: PushCycleItemNodeParsed,
		set: ReadonlyMap<string, TrainingPuzzle>,
	): void {
		const item = this.resolveItem(context, cycle, node, set);

		if (undefined === item) {
			return;
		}

		for (const attempt of node.attempts) {
			this.pushSyncAttemptUseCase.execute(context, training, item, attempt);
		}
	}

	/**
	 * The slot needs its set exercise already resolved, so a branch refused for being outside
	 * the catalogue takes the slot down with it, and its attempts too.
	 */
	private resolveItem(
		context: SyncPushContext,
		cycle: TrainingCycle,
		node: PushCycleItemNodeParsed,
		set: ReadonlyMap<string, TrainingPuzzle>,
	): TrainingCycleItem | undefined {
		const existing = context.rows.cycleItem.find(node, 'cycleItem');

		if (undefined !== existing) {
			const belongsHere = existing.cycle.uuid === cycle.uuid;

			return reuseSyncRow(context, 'cycleItem', node, existing, belongsHere, OTHER_CYCLE);
		}

		const trainingPuzzle = set.get(node.trainingPuzzleRef);

		if (undefined === trainingPuzzle) {
			context.outcome.reject('cycleItem', node, `unknown set entry \`${node.trainingPuzzleRef}\``);

			return undefined;
		}

		return this.claimItem(context, cycle, node, trainingPuzzle);
	}

	private claimItem(
		context: SyncPushContext,
		cycle: TrainingCycle,
		node: PushCycleItemNodeParsed,
		trainingPuzzle: TrainingPuzzle,
	): TrainingCycleItem {
		const position = SyncSlot.itemPosition(cycle.uuid, node.position);

		if (!context.slots.claim(position, SyncSlot.itemExercise(cycle.uuid, trainingPuzzle.uuid))) {
			throw new SyncClashException('cycleItem', node);
		}

		const item = this.applySyncTimestampsUseCase.execute(
			new TrainingCycleItem({ cycle, trainingPuzzle, position: node.position }),
			node,
		);

		return claimSyncRow(context, 'cycleItem', node, item);
	}
}

interface PushedCycle {
	readonly row: TrainingCycle;
	readonly closedHere: boolean;
}

const OTHER_TREE = 'belongs to another training';
const OTHER_CYCLE = 'belongs to another cycle';
