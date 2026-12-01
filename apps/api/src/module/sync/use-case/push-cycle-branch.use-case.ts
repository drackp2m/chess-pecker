import type { PushCycleNodeParsed } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { BadRequestException } from '../../../shared/exception/bad-request.exception';
import { TrainingCycleStatus } from '../../training/definition/training-cycle-status.enum';
import { PuzzleAttempt } from '../../training/puzzle-attempt.entity';
import { TrainingCycle } from '../../training/training-cycle.entity';
import { Training } from '../../training/training.entity';
import { ApplySyncTimestampsUseCase } from '../../training/use-case/apply-sync-timestamps.use-case';
import { SyncClashException } from '../definition/sync-clash.exception';
import { SyncPushContext } from '../definition/sync-push-context.interface';
import { sameMembers, sameOrder } from '../util/sync-list.util';
import { claimSyncRow, reuseSyncRow } from '../util/sync-node.util';
import { SyncSlot } from '../util/sync-slot-index';
import { CYCLE_STEPS, SyncTransition, syncTransition } from '../util/sync-transition.util';

import { PushSyncAttemptUseCase } from './push-sync-attempt.use-case';

/** The cycle branch: the cycles, the order each one fixed, and what was played in it. */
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
	): Promise<void> {
		const ordered = [...nodes].sort((first, second) => first.index - second.index);

		for (const node of ordered) {
			const pushed = this.pushCycle(context, training, node);

			if (undefined === pushed) {
				continue;
			}

			this.pushAttempts(context, training, pushed.row, node);

			if (pushed.closedHere) {
				await this.assertWhole(context, pushed.row);
			}
		}
	}

	private pushCycle(
		context: SyncPushContext,
		training: Training,
		node: PushCycleNodeParsed,
	): PushedCycle | undefined {
		const existing = context.rows.cycle.find(node, 'cycle');

		if (undefined !== existing) {
			return this.reuseCycle(context, training, node, existing);
		}

		const order = this.newOrder(training, node);

		if (context.slots.hasRunningCycle() || !context.slots.claim(SyncSlot.cycle(node.index))) {
			throw new SyncClashException('cycle', node);
		}

		return this.claimCycle(context, training, node, order);
	}

	private newOrder(training: Training, node: PushCycleNodeParsed): string[] {
		const set = training.set ?? undefined;

		if (undefined === set) {
			throw new BadRequestException('the training has no set yet', 'cycle');
		}

		if (undefined === node.order) {
			throw new BadRequestException('is required on a new cycle', 'order');
		}

		if (!sameMembers(node.order, set)) {
			throw new BadRequestException('is not an order of the set', 'order');
		}

		return node.order;
	}

	private claimCycle(
		context: SyncPushContext,
		training: Training,
		node: PushCycleNodeParsed,
		order: string[],
	): PushedCycle {
		const cycle = this.applySyncTimestampsUseCase.execute(
			new TrainingCycle({
				training,
				index: node.index,
				status: node.status as TrainingCycleStatus,
				order,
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
	): PushedCycle | undefined {
		const belongsHere = existing.training.uuid === training.uuid;
		const transition = syncTransition(
			CYCLE_STEPS,
			existing.status,
			node.status as TrainingCycleStatus,
		);

		if (belongsHere && ('clash' === transition || !keepsOrder(existing, node))) {
			throw new SyncClashException('cycle', node);
		}

		const reused = reuseSyncRow(context, 'cycle', node, existing, belongsHere, OTHER_TREE);

		if (undefined === reused) {
			return undefined;
		}

		if ('running' !== node.status) {
			context.slots.stopCycle(reused.uuid);
		}

		return { row: reused, closedHere: this.refreshCycle(reused, node, transition) };
	}

	/**
	 * A cycle uploads open and closes when the device says so. Returns whether this push is
	 * the one that finished it, which is the only claim the server checks afterwards.
	 */
	private refreshCycle(
		row: TrainingCycle,
		node: PushCycleNodeParsed,
		transition: SyncTransition,
	): boolean {
		if ('forward' !== transition) {
			return false;
		}

		row.status = node.status as TrainingCycleStatus;

		this.applySyncTimestampsUseCase.execute(row, node);

		return TrainingCycleStatus.Finished === row.status;
	}

	private pushAttempts(
		context: SyncPushContext,
		training: Training,
		cycle: TrainingCycle,
		node: PushCycleNodeParsed,
	): void {
		for (const attempt of node.attempts) {
			if (cycle.order[attempt.position] !== attempt.lichessId) {
				throw new BadRequestException(
					`is not the exercise in position ${attempt.position.toString()}`,
					'attempt',
				);
			}

			this.pushSyncAttemptUseCase.execute(
				context,
				training,
				{ cycle, position: attempt.position },
				attempt,
			);
		}
	}

	private async assertWhole(context: SyncPushContext, row: TrainingCycle): Promise<void> {
		await context.entityManager.flush();

		const size = row.order.length;
		const played = await context.entityManager.count(PuzzleAttempt, { cycle: row });

		if (played < size) {
			throw new BadRequestException(
				`closes with ${played.toString()} of ${size.toString()} exercises played`,
				'cycle',
			);
		}
	}
}

function keepsOrder(row: TrainingCycle, node: PushCycleNodeParsed): boolean {
	return undefined === node.order || sameOrder(row.order, node.order);
}

interface PushedCycle {
	readonly row: TrainingCycle;
	readonly closedHere: boolean;
}

const OTHER_TREE = 'belongs to another training';
