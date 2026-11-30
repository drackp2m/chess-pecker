import type {
	PushGoalNodeParsed,
	PushTrainingNodeParsed,
	PushTrainingPuzzleNodeParsed,
	PushTrainingRequestParsed,
	PushTrainingResult,
} from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import type { EntityData } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { GenerateNowDateUseCase } from '../../../shared/use-case/generate-now-date.use-case';
import { TrainingFinishedReason } from '../../training/definition/training-finished-reason.enum';
import {
	ACTIVE_TRAINING_STATUSES,
	TrainingStatus,
} from '../../training/definition/training-status.enum';
import { TrainingGoal } from '../../training/training-goal.entity';
import { TrainingPuzzle } from '../../training/training-puzzle.entity';
import { Training } from '../../training/training.entity';
import { ApplySyncTimestampsUseCase } from '../../training/use-case/apply-sync-timestamps.use-case';
import { User } from '../../user/user.entity';
import { SyncPushContext } from '../definition/sync-push-context.interface';
import { SyncPushOutcome } from '../definition/sync-push-outcome';
import { claimSyncRow, loadTreePuzzles, reuseSyncRow } from '../util/sync-node.util';
import { lockUserPushes } from '../util/sync-push-lock.util';
import { SyncSlot } from '../util/sync-slot-index';
import { TRAINING_STEPS, syncTransition } from '../util/sync-transition.util';
import { loadTreeRows } from '../util/sync-tree-rows.util';
import { loadTreeSlots } from '../util/sync-tree-slots.util';

import { PushCalibrationBranchUseCase } from './push-calibration-branch.use-case';
import { PushCycleBranchUseCase } from './push-cycle-branch.use-case';

/**
 * A training's whole tree, topologically ordered in one transaction: a child needs its
 * parent's final uuid. The server checks ownership, dates and constraints, not the flow.
 */
@Injectable()
export class PushTrainingTreeUseCase {
	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(PushCalibrationBranchUseCase)
		private readonly pushCalibrationBranchUseCase: PushCalibrationBranchUseCase,
		@Inject(PushCycleBranchUseCase)
		private readonly pushCycleBranchUseCase: PushCycleBranchUseCase,
		@Inject(ApplySyncTimestampsUseCase)
		private readonly applySyncTimestampsUseCase: ApplySyncTimestampsUseCase,
	) {}

	async execute(user: User, request: PushTrainingRequestParsed): Promise<PushTrainingResult> {
		const node = request.training;
		const receivedAt = new GenerateNowDateUseCase().execute();
		const outcome = new SyncPushOutcome(receivedAt);

		await this.entityManager.transactional(async (entityManager) => {
			await lockUserPushes(entityManager, user);

			const puzzles = await loadTreePuzzles(entityManager, node);
			const rows = await loadTreeRows(entityManager, node);
			const slots = await loadTreeSlots(entityManager, user, node, rows);
			const context: SyncPushContext = { entityManager, receivedAt, puzzles, rows, slots, outcome };
			const training = this.pushTraining(context, user, node);

			if (undefined === training) {
				return;
			}

			this.pushGoals(context, training, node.goals);

			const set = await this.pushSet(context, training, node.puzzles);

			this.pushCalibrationBranchUseCase.execute(context, training, node.rounds);
			await this.pushCycleBranchUseCase.execute(context, training, node.cycles, set);
		});

		return outcome.toResult();
	}

	/** The gate: the tree belongs to whoever pushes it. */
	private pushTraining(
		context: SyncPushContext,
		user: User,
		node: PushTrainingNodeParsed,
	): Training | undefined {
		const existing = context.rows.training.find(node, 'training');

		if (undefined !== existing) {
			if (existing.user.uuid !== user.uuid) {
				throw new ForbiddenException('not allowed', 'training');
			}

			return this.refreshTraining(context, existing, node);
		}

		const active = ACTIVE_TRAINING_STATUSES.includes(node.status as TrainingStatus);

		if (active && !context.slots.claim(SyncSlot.activeTraining)) {
			context.outcome.clash('training', node);

			return undefined;
		}

		return claimSyncRow(context, 'training', node, this.buildTraining(user, node));
	}

	/** Finishing or cancelling a training happens long after its tree went up. */
	private refreshTraining(
		context: SyncPushContext,
		row: Training,
		node: PushTrainingNodeParsed,
	): Training | undefined {
		const transition = syncTransition(TRAINING_STEPS, row.status, node.status as TrainingStatus);

		if ('clash' === transition) {
			context.outcome.clash('training', node);

			return undefined;
		}

		context.outcome.keep('training', node, row.uuid);

		if ('forward' === transition) {
			this.moveTraining(row, node);
		}

		return row;
	}

	private moveTraining(row: Training, node: PushTrainingNodeParsed): void {
		row.status = node.status as TrainingStatus;

		if (undefined !== node.finishedReason) {
			row.finishedReason = node.finishedReason as TrainingFinishedReason;
		}

		if (undefined !== node.finishedAt) {
			row.finishedAt = node.finishedAt;
		}

		this.applySyncTimestampsUseCase.execute(row, node);
	}

	private buildTraining(user: User, node: PushTrainingNodeParsed): Training {
		const data: EntityData<Training> = {
			user,
			status: node.status as TrainingStatus,
		};

		if (undefined !== node.finishedReason) {
			data.finishedReason = node.finishedReason as TrainingFinishedReason;
		}

		if (undefined !== node.finishedAt) {
			data.finishedAt = node.finishedAt;
		}

		return this.applySyncTimestampsUseCase.execute(new Training(data), node);
	}

	private pushGoals(
		context: SyncPushContext,
		training: Training,
		nodes: PushGoalNodeParsed[],
	): void {
		for (const node of nodes) {
			this.pushGoal(context, training, node);
		}
	}

	private pushGoal(context: SyncPushContext, training: Training, node: PushGoalNodeParsed): void {
		const existing = context.rows.trainingGoal.find(node, 'trainingGoal');

		if (undefined !== existing) {
			const belongsHere = existing.training.uuid === training.uuid;

			reuseSyncRow(context, 'trainingGoal', node, existing, belongsHere, OTHER_TREE);

			return;
		}

		if (undefined === node.puzzlesPerDay && undefined === node.endDate) {
			context.outcome.reject('trainingGoal', node, 'puzzlesPerDay or endDate is required');

			return;
		}

		claimSyncRow(context, 'trainingGoal', node, this.buildGoal(training, node));
	}

	private buildGoal(training: Training, node: PushGoalNodeParsed): TrainingGoal {
		const data: EntityData<TrainingGoal> = { training };

		if (undefined !== node.puzzlesPerDay) {
			data.puzzlesPerDay = node.puzzlesPerDay;
		}

		if (undefined !== node.endDate) {
			data.endDate = node.endDate;
		}

		return this.applySyncTimestampsUseCase.execute(new TrainingGoal(data), node);
	}

	/**
	 * The set, indexed both by server uuid and by retry key: a cycle slot may have been born
	 * before or after its exercise went up.
	 */
	private async pushSet(
		context: SyncPushContext,
		training: Training,
		nodes: PushTrainingPuzzleNodeParsed[],
	): Promise<Map<string, TrainingPuzzle>> {
		const stored = await context.entityManager.find(TrainingPuzzle, { training });
		const set = new Map<string, TrainingPuzzle>();

		for (const row of stored) {
			indexSetEntry(set, row);
		}

		for (const node of nodes) {
			const entry = this.pushSetEntry(context, training, node);

			if (undefined !== entry) {
				indexSetEntry(set, entry);
			}
		}

		return set;
	}

	private pushSetEntry(
		context: SyncPushContext,
		training: Training,
		node: PushTrainingPuzzleNodeParsed,
	): TrainingPuzzle | undefined {
		const existing = context.rows.trainingPuzzle.find(node, 'trainingPuzzle');

		if (undefined !== existing) {
			const belongsHere = existing.training.uuid === training.uuid;

			return reuseSyncRow(context, 'trainingPuzzle', node, existing, belongsHere, OTHER_TREE);
		}

		const puzzle = context.puzzles.get(node.lichessId);

		if (undefined === puzzle) {
			context.outcome.reject('trainingPuzzle', node, `unknown puzzle \`${node.lichessId}\``);

			return undefined;
		}

		if (!context.slots.claim(SyncSlot.setEntry(puzzle.uuid))) {
			context.outcome.clash('trainingPuzzle', node);

			return undefined;
		}

		const entry = this.applySyncTimestampsUseCase.execute(
			new TrainingPuzzle({ training, puzzle }),
			node,
		);

		return claimSyncRow(context, 'trainingPuzzle', node, entry);
	}
}

function indexSetEntry(set: Map<string, TrainingPuzzle>, entry: TrainingPuzzle): void {
	set.set(entry.uuid, entry);

	if (undefined !== entry.clientRef) {
		set.set(entry.clientRef, entry);
	}
}

const OTHER_TREE = 'belongs to another training';
