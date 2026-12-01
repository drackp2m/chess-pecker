import type { PushTrainingNodeParsed } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';

import { PuzzleAttempt } from '../../training/puzzle-attempt.entity';
import { TrainingCalibrationPuzzle } from '../../training/training-calibration-puzzle.entity';
import { TrainingCalibrationRound } from '../../training/training-calibration-round.entity';
import { TrainingCycle } from '../../training/training-cycle.entity';
import { TrainingGoal } from '../../training/training-goal.entity';
import { Training } from '../../training/training.entity';

import { SyncKeys, SyncRowIndex, collectKey, loadRowIndex, noKeys } from './sync-row-index';

export interface SyncTreeRows {
	readonly training: SyncRowIndex<Training>;
	readonly trainingGoal: SyncRowIndex<TrainingGoal>;
	readonly calibrationRound: SyncRowIndex<TrainingCalibrationRound>;
	readonly calibrationPuzzle: SyncRowIndex<TrainingCalibrationPuzzle>;
	readonly cycle: SyncRowIndex<TrainingCycle>;
	readonly attempt: SyncRowIndex<PuzzleAttempt>;
}

interface TreeKeys {
	readonly training: SyncKeys;
	readonly trainingGoal: SyncKeys;
	readonly calibrationRound: SyncKeys;
	readonly calibrationPuzzle: SyncKeys;
	readonly cycle: SyncKeys;
	readonly attempt: SyncKeys;
}

export async function loadTreeRows(
	entityManager: EntityManager,
	node: PushTrainingNodeParsed,
): Promise<SyncTreeRows> {
	const keys = collectTreeKeys(node);

	return {
		training: await loadRowIndex(entityManager, Training, keys.training),
		trainingGoal: await loadRowIndex(entityManager, TrainingGoal, keys.trainingGoal),
		calibrationRound: await loadRowIndex(
			entityManager,
			TrainingCalibrationRound,
			keys.calibrationRound,
		),
		calibrationPuzzle: await loadRowIndex(
			entityManager,
			TrainingCalibrationPuzzle,
			keys.calibrationPuzzle,
		),
		cycle: await loadRowIndex(entityManager, TrainingCycle, keys.cycle),
		attempt: await loadRowIndex(entityManager, PuzzleAttempt, keys.attempt),
	};
}

function collectTreeKeys(node: PushTrainingNodeParsed): TreeKeys {
	const keys: TreeKeys = {
		training: noKeys(),
		trainingGoal: noKeys(),
		calibrationRound: noKeys(),
		calibrationPuzzle: noKeys(),
		cycle: noKeys(),
		attempt: noKeys(),
	};

	collectKey(keys.training, node);

	for (const goal of node.goals) {
		collectKey(keys.trainingGoal, goal);
	}

	collectRoundKeys(keys, node);
	collectCycleKeys(keys, node);

	return keys;
}

function collectRoundKeys(keys: TreeKeys, node: PushTrainingNodeParsed): void {
	for (const round of node.rounds) {
		collectKey(keys.calibrationRound, round);

		for (const dealt of round.puzzles) {
			collectKey(keys.calibrationPuzzle, dealt);
		}

		for (const attempt of round.attempts) {
			collectKey(keys.attempt, attempt);
		}
	}
}

function collectCycleKeys(keys: TreeKeys, node: PushTrainingNodeParsed): void {
	for (const cycle of node.cycles) {
		collectKey(keys.cycle, cycle);

		for (const attempt of cycle.attempts) {
			collectKey(keys.attempt, attempt);
		}
	}
}
