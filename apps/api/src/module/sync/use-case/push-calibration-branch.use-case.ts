import type {
	PushCalibrationPuzzleNodeParsed,
	PushCalibrationRoundNodeParsed,
} from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { Puzzle } from '../../puzzle/puzzle.entity';
import { CalibrationRoundKind } from '../../training/definition/calibration-round-kind.enum';
import { CalibrationRoundOutcome } from '../../training/definition/calibration-round-outcome.enum';
import { TrainingCalibrationPuzzle } from '../../training/training-calibration-puzzle.entity';
import { TrainingCalibrationRound } from '../../training/training-calibration-round.entity';
import { Training } from '../../training/training.entity';
import { ApplySyncTimestampsUseCase } from '../../training/use-case/apply-sync-timestamps.use-case';
import { SyncClashException } from '../definition/sync-clash.exception';
import { SyncPushContext } from '../definition/sync-push-context.interface';
import { claimSyncRow, reuseSyncRow } from '../util/sync-node.util';
import { SyncSlot } from '../util/sync-slot-index';
import { ROUND_STEPS, SyncTransition, syncTransition } from '../util/sync-transition.util';

import { PushSyncAttemptUseCase } from './push-sync-attempt.use-case';

/** The calibration branch: the rounds, what each dealt out, and what was played in them. */
@Injectable()
export class PushCalibrationBranchUseCase {
	constructor(
		@Inject(PushSyncAttemptUseCase)
		private readonly pushSyncAttemptUseCase: PushSyncAttemptUseCase,
		@Inject(ApplySyncTimestampsUseCase)
		private readonly applySyncTimestampsUseCase: ApplySyncTimestampsUseCase,
	) {}

	execute(
		context: SyncPushContext,
		training: Training,
		nodes: PushCalibrationRoundNodeParsed[],
	): void {
		for (const node of nodes) {
			const round = this.pushRound(context, training, node);

			if (undefined === round) {
				continue;
			}

			for (const dealt of node.puzzles) {
				this.pushDealt(context, round, dealt);
			}

			for (const attempt of node.attempts) {
				this.pushSyncAttemptUseCase.execute(context, training, round, attempt);
			}
		}
	}

	private pushRound(
		context: SyncPushContext,
		training: Training,
		node: PushCalibrationRoundNodeParsed,
	): TrainingCalibrationRound | undefined {
		const existing = context.rows.calibrationRound.find(node, 'calibrationRound');

		if (undefined !== existing) {
			return this.reuseRound(context, training, node, existing);
		}

		if (!context.slots.claim(SyncSlot.round(node.index))) {
			throw new SyncClashException('calibrationRound', node);
		}

		return claimSyncRow(context, 'calibrationRound', node, this.buildRound(training, node));
	}

	private reuseRound(
		context: SyncPushContext,
		training: Training,
		node: PushCalibrationRoundNodeParsed,
		existing: TrainingCalibrationRound,
	): TrainingCalibrationRound | undefined {
		const belongsHere = existing.training.uuid === training.uuid;
		const outcome = node.outcome as CalibrationRoundOutcome;
		const transition = syncTransition(ROUND_STEPS, existing.outcome, outcome);

		if (belongsHere && 'clash' === transition) {
			throw new SyncClashException('calibrationRound', node);
		}

		const reused = reuseSyncRow(
			context,
			'calibrationRound',
			node,
			existing,
			belongsHere,
			OTHER_TREE,
		);

		if (undefined !== reused) {
			this.refreshRound(reused, node, transition);
		}

		return reused;
	}

	/** A round uploads open and decides afterwards: raise, lower, or accept the band. */
	private refreshRound(
		row: TrainingCalibrationRound,
		node: PushCalibrationRoundNodeParsed,
		transition: SyncTransition,
	): void {
		if ('forward' !== transition) {
			return;
		}

		row.outcome = node.outcome as CalibrationRoundOutcome;

		this.applySyncTimestampsUseCase.execute(row, node);
	}

	private buildRound(
		training: Training,
		node: PushCalibrationRoundNodeParsed,
	): TrainingCalibrationRound {
		return this.applySyncTimestampsUseCase.execute(
			new TrainingCalibrationRound({
				training,
				index: node.index,
				kind: node.kind as CalibrationRoundKind,
				rating: node.rating,
				outcome: node.outcome as CalibrationRoundOutcome,
			}),
			node,
		);
	}

	/** Which exercises the round dealt out, which is what makes it reconstructible. */
	private pushDealt(
		context: SyncPushContext,
		round: TrainingCalibrationRound,
		node: PushCalibrationPuzzleNodeParsed,
	): void {
		const existing = context.rows.calibrationPuzzle.find(node, 'calibrationPuzzle');

		if (undefined !== existing) {
			const belongsHere = existing.calibrationRound.uuid === round.uuid;

			reuseSyncRow(context, 'calibrationPuzzle', node, existing, belongsHere, OTHER_ROUND);

			return;
		}

		const puzzle = context.puzzles.get(node.lichessId);

		if (undefined === puzzle) {
			context.outcome.reject('calibrationPuzzle', node, `unknown puzzle \`${node.lichessId}\``);

			return;
		}

		this.claimDealt(context, round, node, puzzle);
	}

	private claimDealt(
		context: SyncPushContext,
		round: TrainingCalibrationRound,
		node: PushCalibrationPuzzleNodeParsed,
		puzzle: Puzzle,
	): void {
		const position = SyncSlot.dealtPosition(round.uuid, node.position);

		if (!context.slots.claim(position, SyncSlot.dealtPuzzle(round.uuid, puzzle.uuid))) {
			throw new SyncClashException('calibrationPuzzle', node);
		}

		const dealt = this.applySyncTimestampsUseCase.execute(
			new TrainingCalibrationPuzzle({ calibrationRound: round, puzzle, position: node.position }),
			node,
		);

		claimSyncRow(context, 'calibrationPuzzle', node, dealt);
	}
}

const OTHER_TREE = 'belongs to another training';
const OTHER_ROUND = 'belongs to another round';
