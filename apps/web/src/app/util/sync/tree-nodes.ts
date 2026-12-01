import type {
	PushAttemptNode,
	PushCalibrationRoundNode,
	PushCycleNode,
	PushGoalNode,
	PushTrainingNode,
	TrainingStatus,
} from '@chesspecker/api-definitions';

import { SyncPolicy } from '@app/definition/sync-policy.constant';
import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import {
	CalibrationRoundRow,
	TrainingCycleRow,
	TrainingGoalRow,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';
import { isRejected } from '@app/util/sync/local-record';
import { LocalCycle, LocalRound, LocalTree } from '@app/util/sync/local-tree';
import {
	SyncManifestBuilder,
	attemptWeight,
	isWaiting,
	listWeight,
	syncNode,
	travels,
} from '@app/util/sync/sync-manifest';
import { listUnplayedDealt } from '@app/util/training/calibration-round';
import { isCyclePlayed } from '@app/util/training/cycle-play';

interface CyclePush {
	readonly node?: PushCycleNode;
	readonly holds: boolean;
}

const FINAL_STATUSES: readonly TrainingStatus[] = ['finished', 'cancelled'];

export function trainingNode(manifest: SyncManifestBuilder, tree: LocalTree): PushTrainingNode {
	const { training } = tree;
	const set = isWaiting(training) ? training.set : undefined;

	manifest.add('training', training, undefined === set ? SyncPolicy.rowBytes : listWeight(set));

	const goals = goalNodes(manifest, tree.goals);
	const rounds = roundNodes(manifest, tree.rounds);
	const cycles = cycleNodes(manifest, tree.cycles);
	const isOpen =
		manifest.isCut &&
		isWaiting(training) &&
		undefined !== training.syncedAt &&
		FINAL_STATUSES.includes(training.status);

	if (isOpen) {
		manifest.reopen('training', training);
	}

	return {
		...syncNode(training),
		...(isOpen ? { status: openStatus(tree) } : trainingClosure(training)),
		...(undefined === set || 0 === set.length ? {} : { set: [...set] }),
		goals,
		rounds,
		cycles,
	};
}

function trainingClosure(
	training: TrainingRow,
): Pick<PushTrainingNode, 'status' | 'finishedReason' | 'finishedAt'> {
	const { status, finishedReason, finishedAt } = training;

	return {
		status,
		...(undefined === finishedReason ? {} : { finishedReason }),
		...(undefined === finishedAt ? {} : { finishedAt: finishedAt.toISOString() }),
	};
}

function openStatus(tree: LocalTree): TrainingStatus {
	if (0 < tree.cycles.length) {
		return 'running';
	}

	return tree.rounds.some((round) => 'accept' === round.row.outcome) ? 'planning' : 'calibrating';
}

function goalNodes(
	manifest: SyncManifestBuilder,
	rows: readonly TrainingGoalRow[],
): PushGoalNode[] {
	const nodes: PushGoalNode[] = [];

	for (const row of rows) {
		if (!isWaiting(row)) {
			continue;
		}

		if (!manifest.add('trainingGoal', row)) {
			break;
		}

		nodes.push({
			...syncNode(row),
			...(undefined === row.puzzlesPerDay ? {} : { puzzlesPerDay: row.puzzlesPerDay }),
			...(undefined === row.endDate ? {} : { endDate: row.endDate }),
		});
	}

	return nodes;
}

function roundNodes(
	manifest: SyncManifestBuilder,
	rounds: readonly LocalRound[],
): PushCalibrationRoundNode[] {
	const nodes: PushCalibrationRoundNode[] = [];

	for (const round of rounds) {
		if (manifest.isCut) {
			break;
		}

		const node = roundNode(manifest, round);

		if (undefined !== node) {
			nodes.push(node);
		}
	}

	return nodes;
}

function roundNode(
	manifest: SyncManifestBuilder,
	round: LocalRound,
): PushCalibrationRoundNode | undefined {
	const { row, attempts } = round;
	const canDecide = canDecideUp(round);
	const hasWaiting = attempts.some((attempt) => isWaiting(attempt));
	const isStuck = !canDecide && undefined !== row.syncedAt && !hasWaiting;
	const dealt = isWaiting(row) && 0 < row.dealt.length ? row.dealt : undefined;
	const weight = undefined === dealt ? SyncPolicy.rowBytes : listWeight(dealt);

	if (isRejected(row) || isStuck || !manifest.add('calibrationRound', row, weight)) {
		return undefined;
	}

	const played = attemptNodes(manifest, attempts);

	if (!travels(row, played)) {
		return undefined;
	}

	const isOpen = isWaiting(row) && 'pending' !== row.outcome && (manifest.isCut || !canDecide);

	if (isOpen) {
		manifest.reopen('calibrationRound', row);
	}

	return toRoundNode(row, isOpen, dealt, played);
}

function toRoundNode(
	row: CalibrationRoundRow,
	isOpen: boolean,
	dealt: readonly string[] | undefined,
	attempts: PushAttemptNode[],
): PushCalibrationRoundNode {
	return {
		...syncNode(row),
		index: row.index,
		kind: row.kind,
		rating: row.rating,
		outcome: isOpen ? 'pending' : row.outcome,
		...(undefined === dealt ? {} : { dealt: [...dealt] }),
		attempts,
	};
}

function canDecideUp({ row, attempts }: LocalRound): boolean {
	return (
		'pending' === row.outcome ||
		0 ===
			listUnplayedDealt(
				row,
				attempts.filter((attempt) => !isRejected(attempt)),
			).length
	);
}

function cycleNodes(manifest: SyncManifestBuilder, cycles: readonly LocalCycle[]): PushCycleNode[] {
	const nodes: PushCycleNode[] = [];

	for (const cycle of cycles) {
		if (manifest.isCut || isRejected(cycle.row)) {
			break;
		}

		const pushed = cycleNode(manifest, cycle);

		if (undefined !== pushed.node) {
			nodes.push(pushed.node);
		}

		if (pushed.holds) {
			break;
		}
	}

	return nodes;
}

function cycleNode(manifest: SyncManifestBuilder, cycle: LocalCycle): CyclePush {
	const { row } = cycle;
	const hasWaiting = cycle.attempts.some((attempt) => isWaiting(attempt));
	const canClose = canCloseUp(cycle);

	if (!isWaiting(row) && !hasWaiting) {
		return { holds: false };
	}

	if (!hasWaiting && !canClose && undefined !== row.syncedAt) {
		return { holds: true };
	}

	const order = isWaiting(row) && 0 < row.order.length ? row.order : undefined;

	if (!manifest.add('cycle', row, undefined === order ? SyncPolicy.rowBytes : listWeight(order))) {
		return { holds: true };
	}

	const attempts = attemptNodes(manifest, cycle.attempts);
	const isOpen = isWaiting(row) && 'running' !== row.status && (manifest.isCut || !canClose);

	if (isOpen) {
		manifest.reopen('cycle', row);
	}

	return { node: toCycleNode(row, isOpen, order, attempts), holds: isOpen };
}

function toCycleNode(
	row: TrainingCycleRow,
	isOpen: boolean,
	order: readonly string[] | undefined,
	attempts: PushAttemptNode[],
): PushCycleNode {
	return {
		...syncNode(row),
		index: row.index,
		status: isOpen ? 'running' : row.status,
		...(undefined === order ? {} : { order: [...order] }),
		attempts,
	};
}

function canCloseUp({ row, attempts }: LocalCycle): boolean {
	return (
		'finished' !== row.status ||
		isCyclePlayed(
			row,
			attempts.filter((attempt) => !isRejected(attempt)),
		)
	);
}

function attemptNodes(
	manifest: SyncManifestBuilder,
	attempts: readonly AttemptRow[],
): PushAttemptNode[] {
	const nodes: PushAttemptNode[] = [];

	for (const row of attempts) {
		if (undefined === row.position || !isWaiting(row)) {
			continue;
		}

		if (!manifest.add('attempt', row, attemptWeight(row))) {
			break;
		}

		nodes.push(toAttemptNode(row, row.position));
	}

	return nodes;
}

function toAttemptNode(row: AttemptRow, position: number): PushAttemptNode {
	return {
		...syncNode(row),
		lichessId: row.lichessId,
		position,
		durationMs: row.durationMs,
		solved: row.solved,
		closure: row.closure,
		hintUsed: row.hintUsed,
		mistakeCount: row.mistakeCount,
		record: [...row.record],
		freePlayRuns: row.freePlayRuns.map((run) => ({ at: run.at, events: [...run.events] })),
	};
}
