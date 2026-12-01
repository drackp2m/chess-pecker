import type {
	PushTrainingNodeParsed,
	SyncEntity,
	SyncNodeParsed,
} from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';

import { TrainingCycleStatus } from '../../training/definition/training-cycle-status.enum';
import { ACTIVE_TRAINING_STATUSES } from '../../training/definition/training-status.enum';
import { PuzzleAttempt } from '../../training/puzzle-attempt.entity';
import { TrainingCalibrationPuzzle } from '../../training/training-calibration-puzzle.entity';
import { TrainingCalibrationRound } from '../../training/training-calibration-round.entity';
import { TrainingCycle } from '../../training/training-cycle.entity';
import { Training } from '../../training/training.entity';
import { User } from '../../user/user.entity';

import { SyncRow, SyncRowIndex } from './sync-row-index';
import { SyncSlot, SyncSlotIndex } from './sync-slot-index';
import { SyncTreeRows } from './sync-tree-rows.util';

export async function loadTreeSlots(
	entityManager: EntityManager,
	user: User,
	node: PushTrainingNodeParsed,
	rows: SyncTreeRows,
): Promise<SyncSlotIndex> {
	const training = rows.training.find(node, 'training');

	if (undefined === training) {
		const active = await entityManager.count(Training, {
			user,
			status: { $in: [...ACTIVE_TRAINING_STATUSES] },
		});

		return new SyncSlotIndex(0 < active ? [SyncSlot.activeTraining] : []);
	}

	if (training.user.uuid !== user.uuid) {
		return new SyncSlotIndex();
	}

	return storedTreeSlots(entityManager, training, node, rows);
}

async function storedTreeSlots(
	entityManager: EntityManager,
	training: Training,
	node: PushTrainingNodeParsed,
	rows: SyncTreeRows,
): Promise<SyncSlotIndex> {
	const cycles = await cycleRows(entityManager, training, node, rows);
	const running = cycles.filter((cycle) => TrainingCycleStatus.Running === cycle.status);

	return new SyncSlotIndex(
		[
			...(await roundSlots(entityManager, training, node, rows)),
			...(await dealtSlots(entityManager, node, rows)),
			...(await roundAttemptSlots(entityManager, node, rows)),
			...cycles.map((cycle) => SyncSlot.cycle(cycle.index)),
			...(await cycleAttemptSlots(entityManager, node, rows)),
		],
		running.map((cycle) => cycle.uuid),
	);
}

async function roundSlots(
	entityManager: EntityManager,
	training: Training,
	node: PushTrainingNodeParsed,
	rows: SyncTreeRows,
): Promise<string[]> {
	if (!anyNew(rows.calibrationRound, 'calibrationRound', node.rounds)) {
		return [];
	}

	const rounds = await entityManager.find(TrainingCalibrationRound, { training });

	return rounds.map((round) => SyncSlot.round(round.index));
}

async function dealtSlots(
	entityManager: EntityManager,
	node: PushTrainingNodeParsed,
	rows: SyncTreeRows,
): Promise<string[]> {
	const rounds = storedWithNew(rows.calibrationRound, 'calibrationRound', node.rounds, (round) =>
		anyNew(rows.calibrationPuzzle, 'calibrationPuzzle', round.puzzles),
	);

	if (0 === rounds.length) {
		return [];
	}

	const dealt = await entityManager.find(
		TrainingCalibrationPuzzle,
		{ calibrationRound: { $in: rounds } },
		{ fields: ['calibrationRound', 'position', 'puzzle'] },
	);

	return dealt.flatMap((row) => [
		SyncSlot.dealtPosition(row.calibrationRound.uuid, row.position),
		SyncSlot.dealtPuzzle(row.calibrationRound.uuid, row.puzzle.uuid),
	]);
}

async function roundAttemptSlots(
	entityManager: EntityManager,
	node: PushTrainingNodeParsed,
	rows: SyncTreeRows,
): Promise<string[]> {
	const rounds = storedWithNew(rows.calibrationRound, 'calibrationRound', node.rounds, (round) =>
		anyNew(rows.attempt, 'attempt', round.attempts),
	);

	if (0 === rounds.length) {
		return [];
	}

	const attempts = await entityManager.find(
		PuzzleAttempt,
		{ calibrationRound: { $in: rounds } },
		{ fields: ['calibrationRound', 'puzzle'] },
	);

	return attempts.flatMap((row) =>
		undefined === row.calibrationRound
			? []
			: [SyncSlot.roundAttempt(row.calibrationRound.uuid, row.puzzle.uuid)],
	);
}

async function cycleRows(
	entityManager: EntityManager,
	training: Training,
	node: PushTrainingNodeParsed,
	rows: SyncTreeRows,
): Promise<TrainingCycle[]> {
	if (!anyNew(rows.cycle, 'cycle', node.cycles)) {
		return [];
	}

	return entityManager.find(TrainingCycle, { training });
}

async function cycleAttemptSlots(
	entityManager: EntityManager,
	node: PushTrainingNodeParsed,
	rows: SyncTreeRows,
): Promise<string[]> {
	const cycles = storedWithNew(rows.cycle, 'cycle', node.cycles, (cycle) =>
		anyNew(rows.attempt, 'attempt', cycle.attempts),
	);

	if (0 === cycles.length) {
		return [];
	}

	const attempts = await entityManager.find(
		PuzzleAttempt,
		{ cycle: { $in: cycles } },
		{ fields: ['cycle', 'position'] },
	);

	return attempts.flatMap((row) => {
		const cycle = row.cycle?.uuid;
		const position = row.position ?? undefined;

		return undefined === cycle || undefined === position
			? []
			: [SyncSlot.cycleAttempt(cycle, position)];
	});
}

function anyNew<T extends SyncRow>(
	index: SyncRowIndex<T>,
	entity: SyncEntity,
	nodes: readonly SyncNodeParsed[],
): boolean {
	return nodes.some((node) => undefined === index.find(node, entity));
}

function storedWithNew<T extends SyncRow, N extends SyncNodeParsed>(
	index: SyncRowIndex<T>,
	entity: SyncEntity,
	nodes: readonly N[],
	hasNew: (node: N) => boolean,
): string[] {
	return nodes.flatMap((node) => {
		const row = index.find(node, entity);

		return undefined !== row && hasNew(node) ? [row.uuid] : [];
	});
}
