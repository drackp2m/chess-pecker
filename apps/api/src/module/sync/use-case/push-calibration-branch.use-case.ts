import type { PushCalibrationRoundNodeParsed } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { BadRequestException } from '../../../shared/exception/bad-request.exception';
import { CalibrationRoundKind } from '../../training/definition/calibration-round-kind.enum';
import { CalibrationRoundOutcome } from '../../training/definition/calibration-round-outcome.enum';
import { TrainingCalibrationRound } from '../../training/training-calibration-round.entity';
import { Training } from '../../training/training.entity';
import { ApplySyncTimestampsUseCase } from '../../training/use-case/apply-sync-timestamps.use-case';
import { SyncClashException } from '../definition/sync-clash.exception';
import { SyncPushContext } from '../definition/sync-push-context.interface';
import { assertPlayedWhole } from '../util/sync-closure.util';
import { hasRepeats, sameOrder } from '../util/sync-list.util';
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

	async execute(
		context: SyncPushContext,
		training: Training,
		nodes: PushCalibrationRoundNodeParsed[],
	): Promise<void> {
		for (const node of nodes) {
			const pushed = this.pushRound(context, training, node);

			if (undefined === pushed) {
				continue;
			}

			this.pushAttempts(context, training, pushed.row, node);

			if (pushed.closedHere) {
				await assertPlayedWhole(
					context,
					{ calibrationRound: pushed.row },
					pushed.row.dealt.length,
					'calibrationRound',
				);
			}
		}
	}

	private pushRound(
		context: SyncPushContext,
		training: Training,
		node: PushCalibrationRoundNodeParsed,
	): PushedRound | undefined {
		const existing = context.rows.calibrationRound.find(node, 'calibrationRound');

		if (undefined !== existing) {
			return this.reuseRound(context, training, node, existing);
		}

		const dealt = this.newDealt(context, node);

		if (!context.slots.claim(SyncSlot.round(node.index))) {
			throw new SyncClashException('calibrationRound', node);
		}

		return {
			row: claimSyncRow(context, 'calibrationRound', node, this.buildRound(training, node, dealt)),
			closedHere: CalibrationRoundOutcome.Pending !== (node.outcome as CalibrationRoundOutcome),
		};
	}

	private newDealt(context: SyncPushContext, node: PushCalibrationRoundNodeParsed): string[] {
		if (undefined === node.dealt) {
			throw new BadRequestException('is required on a new round', 'dealt');
		}

		if (hasRepeats(node.dealt)) {
			throw new BadRequestException('lists an exercise twice', 'dealt');
		}

		const unknown = node.dealt.find((lichessId) => !context.puzzles.has(lichessId));

		if (undefined !== unknown) {
			throw new BadRequestException(`unknown puzzle \`${unknown}\``, 'dealt');
		}

		return node.dealt;
	}

	private reuseRound(
		context: SyncPushContext,
		training: Training,
		node: PushCalibrationRoundNodeParsed,
		existing: TrainingCalibrationRound,
	): PushedRound | undefined {
		const belongsHere = existing.training.uuid === training.uuid;
		const outcome = node.outcome as CalibrationRoundOutcome;
		const transition = syncTransition(ROUND_STEPS, existing.outcome, outcome);

		if (belongsHere && ('clash' === transition || !keepsDealt(existing, node))) {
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

		if (undefined === reused) {
			return undefined;
		}

		return { row: reused, closedHere: this.refreshRound(reused, node, transition) };
	}

	/**
	 * A round uploads open and decides afterwards: raise, lower, or accept the band. Returns
	 * whether this push is the one that decided it, which the server checks afterwards.
	 */
	private refreshRound(
		row: TrainingCalibrationRound,
		node: PushCalibrationRoundNodeParsed,
		transition: SyncTransition,
	): boolean {
		if ('forward' !== transition) {
			return false;
		}

		row.outcome = node.outcome as CalibrationRoundOutcome;

		this.applySyncTimestampsUseCase.execute(row, node);

		return CalibrationRoundOutcome.Pending !== row.outcome;
	}

	private pushAttempts(
		context: SyncPushContext,
		training: Training,
		round: TrainingCalibrationRound,
		node: PushCalibrationRoundNodeParsed,
	): void {
		for (const attempt of node.attempts) {
			this.pushSyncAttemptUseCase.execute(
				context,
				training,
				{ round, position: attempt.position },
				attempt,
			);
		}
	}

	private buildRound(
		training: Training,
		node: PushCalibrationRoundNodeParsed,
		dealt: string[],
	): TrainingCalibrationRound {
		return this.applySyncTimestampsUseCase.execute(
			new TrainingCalibrationRound({
				training,
				index: node.index,
				kind: node.kind as CalibrationRoundKind,
				rating: node.rating,
				outcome: node.outcome as CalibrationRoundOutcome,
				dealt,
			}),
			node,
		);
	}
}

interface PushedRound {
	readonly row: TrainingCalibrationRound;
	readonly closedHere: boolean;
}

function keepsDealt(row: TrainingCalibrationRound, node: PushCalibrationRoundNodeParsed): boolean {
	return undefined === node.dealt || sameOrder(row.dealt, node.dealt);
}

const OTHER_TREE = 'belongs to another training';
