import type { PushAttemptNodeParsed } from '@chesspecker/api-definitions';
import { EntityData } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { BadRequestException } from '../../../shared/exception/bad-request.exception';
import { Puzzle } from '../../puzzle/puzzle.entity';
import { PuzzleAttemptClosure } from '../../training/definition/puzzle-attempt-closure.enum';
import { PuzzleAttemptKind } from '../../training/definition/puzzle-attempt-kind.enum';
import { PuzzleAttempt } from '../../training/puzzle-attempt.entity';
import { Training } from '../../training/training.entity';
import { ApplySyncTimestampsUseCase } from '../../training/use-case/apply-sync-timestamps.use-case';
import { SyncAttemptSlot } from '../definition/sync-attempt-slot.interface';
import { SyncClashException } from '../definition/sync-clash.exception';
import { SyncPushContext } from '../definition/sync-push-context.interface';
import { claimSyncRow, reuseSyncRow } from '../util/sync-node.util';
import { SyncSlot } from '../util/sync-slot-index';

interface AttemptParent {
	readonly data: EntityData<PuzzleAttempt>;
	readonly belongsHere: (attempt: PuzzleAttempt) => boolean;
	readonly slot: string;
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
		slot: SyncAttemptSlot,
		node: PushAttemptNodeParsed,
	): void {
		const { position } = slot;

		if ('round' in slot) {
			const { round } = slot;

			assertPlaced(round.dealt, node);
			this.push(context, node, {
				data: { training, kind: PuzzleAttemptKind.Calibration, calibrationRound: round, position },
				belongsHere: (attempt) =>
					attempt.calibrationRound?.uuid === round.uuid && attempt.position === position,
				slot: SyncSlot.roundAttempt(round.uuid, position),
			});

			return;
		}

		const { cycle } = slot;

		assertPlaced(cycle.order, node);
		this.push(context, node, {
			data: { training, kind: PuzzleAttemptKind.Cycle, cycle, position },
			belongsHere: (attempt) => attempt.cycle?.uuid === cycle.uuid && attempt.position === position,
			slot: SyncSlot.cycleAttempt(cycle.uuid, position),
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

		if (!context.slots.claim(parent.slot)) {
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

function assertPlaced(lichessIds: readonly string[], node: PushAttemptNodeParsed): void {
	if (lichessIds[node.position] !== node.lichessId) {
		throw new BadRequestException(
			`is not the exercise in position ${node.position.toString()}`,
			'attempt',
		);
	}
}

/**
 * The same slot solved on two devices. The server keeps the first; the second is not lost,
 * still being on its device, but it stops being retried.
 */
const OTHER_SLOT = 'belongs to another slot';
