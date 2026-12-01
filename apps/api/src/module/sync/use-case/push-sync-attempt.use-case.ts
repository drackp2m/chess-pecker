import type { PushAttemptNodeParsed } from '@chesspecker/api-definitions';
import { EntityData } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { Puzzle } from '../../puzzle/puzzle.entity';
import { PuzzleAttemptClosure } from '../../training/definition/puzzle-attempt-closure.enum';
import { PuzzleAttemptKind } from '../../training/definition/puzzle-attempt-kind.enum';
import { PuzzleAttempt } from '../../training/puzzle-attempt.entity';
import { TrainingCalibrationRound } from '../../training/training-calibration-round.entity';
import { Training } from '../../training/training.entity';
import { ApplySyncTimestampsUseCase } from '../../training/use-case/apply-sync-timestamps.use-case';
import { SyncClashException } from '../definition/sync-clash.exception';
import { SyncCycleSlot } from '../definition/sync-cycle-slot.interface';
import { SyncPushContext } from '../definition/sync-push-context.interface';
import { claimSyncRow, reuseSyncRow } from '../util/sync-node.util';
import { SyncSlot } from '../util/sync-slot-index';

interface AttemptParent {
	readonly data: EntityData<PuzzleAttempt>;
	readonly belongsHere: (attempt: PuzzleAttempt) => boolean;
	readonly slot: (puzzle: Puzzle) => string;
}

/**
 * The attempt: the leaf of the tree, and the only table that grows without a ceiling. Its
 * kind comes from what it hangs off, so the table's `check` holds by construction.
 */
@Injectable()
export class PushSyncAttemptUseCase {
	constructor(
		@Inject(ApplySyncTimestampsUseCase)
		private readonly applySyncTimestampsUseCase: ApplySyncTimestampsUseCase,
	) {}

	execute(
		context: SyncPushContext,
		training: Training,
		parent: TrainingCalibrationRound | SyncCycleSlot,
		node: PushAttemptNodeParsed,
	): void {
		if (parent instanceof TrainingCalibrationRound) {
			this.push(context, node, {
				data: { training, kind: PuzzleAttemptKind.Calibration, calibrationRound: parent },
				belongsHere: (attempt) => attempt.calibrationRound?.uuid === parent.uuid,
				slot: (puzzle) => SyncSlot.roundAttempt(parent.uuid, puzzle.uuid),
			});

			return;
		}

		const { cycle, position } = parent;

		this.push(context, node, {
			data: { training, kind: PuzzleAttemptKind.Cycle, cycle, position },
			belongsHere: (attempt) => attempt.cycle?.uuid === cycle.uuid && attempt.position === position,
			slot: () => SyncSlot.cycleAttempt(cycle.uuid, position),
		});
	}

	private push(context: SyncPushContext, node: PushAttemptNodeParsed, parent: AttemptParent): void {
		const existing = context.rows.attempt.find(node, 'attempt');

		if (undefined !== existing) {
			reuseSyncRow(context, 'attempt', node, existing, parent.belongsHere(existing), OTHER_SLOT);

			return;
		}

		const puzzle = context.puzzles.get(node.lichessId);

		if (undefined === puzzle) {
			context.outcome.reject('attempt', node, `unknown puzzle \`${node.lichessId}\``);

			return;
		}

		if (!context.slots.claim(parent.slot(puzzle))) {
			throw new SyncClashException('attempt', node);
		}

		claimSyncRow(context, 'attempt', node, this.build(node, parent.data, puzzle));
	}

	private build(
		node: PushAttemptNodeParsed,
		parent: EntityData<PuzzleAttempt>,
		puzzle: Puzzle,
	): PuzzleAttempt {
		return this.applySyncTimestampsUseCase.execute(
			new PuzzleAttempt({
				...parent,
				puzzle,
				durationMs: node.durationMs,
				solved: node.solved,
				closure: node.closure as PuzzleAttemptClosure,
				hintUsed: node.hintUsed,
				mistakeCount: node.mistakeCount,
				record: node.record,
				freePlayRuns: node.freePlayRuns,
			}),
			node,
		);
	}
}

/**
 * The same slot solved on two devices. The server keeps the first; the second is not lost,
 * still being on its device, but it stops being retried.
 */
const OTHER_SLOT = 'belongs to another slot';
