import { Inject, Injectable } from '@nestjs/common';

import { toIsoDate } from '../../../shared/util/to-iso-date';
import { Puzzle } from '../../puzzle/puzzle.entity';
import { PuzzleRepository } from '../../puzzle/puzzle.repository';
import { TrainingCalibrationPuzzle } from '../../training/training-calibration-puzzle.entity';
import { TrainingCalibrationPuzzleRepository } from '../../training/training-calibration-puzzle.repository';
import { TrainingCalibrationRoundRepository } from '../../training/training-calibration-round.repository';
import { TrainingCycle } from '../../training/training-cycle.entity';
import { TrainingCycleRepository } from '../../training/training-cycle.repository';
import { TrainingGoalRepository } from '../../training/training-goal.repository';
import { Training } from '../../training/training.entity';
import {
	SyncTrainingTree,
	SyncTreeCycleNode,
	SyncTreeDealtNode,
	SyncTreeGoalNode,
	SyncTreeRoundNode,
	SyncTreeRow,
	SyncTreeTrainingNode,
} from '../definition/sync-training-tree.interface';

interface SyncedEntity {
	uuid: string;
	clientRef?: string;
	createdAt: Date;
	updatedAt: Date;
	receivedAt: Date;
}

@Injectable()
export class GetTrainingTreeUseCase {
	constructor(
		@Inject(TrainingGoalRepository)
		private readonly trainingGoalRepository: TrainingGoalRepository,
		@Inject(TrainingCalibrationRoundRepository)
		private readonly calibrationRoundRepository: TrainingCalibrationRoundRepository,
		@Inject(TrainingCalibrationPuzzleRepository)
		private readonly calibrationPuzzleRepository: TrainingCalibrationPuzzleRepository,
		@Inject(TrainingCycleRepository)
		private readonly trainingCycleRepository: TrainingCycleRepository,
		@Inject(PuzzleRepository)
		private readonly puzzleRepository: PuzzleRepository,
	) {}

	async execute(training: Training, since?: Date): Promise<SyncTrainingTree> {
		const uuid = training.uuid;
		const set = movedSince(training, since) ? (training.set ?? undefined) : undefined;
		const dealt = await this.calibrationPuzzleRepository.getManyByTraining(uuid, since);
		const cycles = await this.trainingCycleRepository.getManyByTraining(uuid);

		return {
			training: toTrainingNode(training, set),
			goals: await this.goalNodes(uuid),
			rounds: await this.roundNodes(uuid, dealt),
			cycles: cycles.map((cycle) => toCycleNode(cycle, since)),
			puzzles: await this.collectPuzzles(set ?? [], dealt),
		};
	}

	private async goalNodes(trainingUuid: string): Promise<SyncTreeGoalNode[]> {
		const goals = await this.trainingGoalRepository.getManyByTraining(trainingUuid);

		return goals.map((goal) => {
			const puzzlesPerDay = goal.puzzlesPerDay ?? undefined;
			const endDate = goal.endDate ?? undefined;

			return {
				...toRow(goal),
				...(undefined === puzzlesPerDay ? {} : { puzzlesPerDay }),
				...(undefined === endDate ? {} : { endDate: toDateString(endDate) }),
			};
		});
	}

	private async roundNodes(
		trainingUuid: string,
		dealt: TrainingCalibrationPuzzle[],
	): Promise<SyncTreeRoundNode[]> {
		const rounds = await this.calibrationRoundRepository.getManyByTraining(trainingUuid);
		const byRound = groupBy(dealt, (row) => row.calibrationRound.uuid);

		return rounds.map((round) => ({
			...toRow(round),
			index: round.index,
			kind: round.kind,
			rating: round.rating,
			outcome: round.outcome,
			puzzles: (byRound.get(round.uuid) ?? []).map((row) => toDealtNode(row)),
		}));
	}

	private async collectPuzzles(
		set: readonly string[],
		dealt: TrainingCalibrationPuzzle[],
	): Promise<Puzzle[]> {
		const puzzles = new Map<string, Puzzle>();

		for (const puzzle of await this.puzzleRepository.getManyByLichessIds(set)) {
			puzzles.set(puzzle.lichessId, puzzle);
		}

		for (const row of dealt) {
			puzzles.set(row.puzzle.lichessId, row.puzzle);
		}

		return [...puzzles.values()];
	}
}

function movedSince(row: SyncedEntity, since?: Date): boolean {
	return undefined === since || row.receivedAt > since;
}

function toRow(entity: SyncedEntity): SyncTreeRow {
	const clientRef = entity.clientRef ?? undefined;

	return {
		uuid: entity.uuid,
		...(undefined === clientRef ? {} : { clientRef }),
		createdAt: toIsoDate(entity.createdAt),
		updatedAt: toIsoDate(entity.updatedAt),
		receivedAt: toIsoDate(entity.receivedAt),
	};
}

function toTrainingNode(training: Training, set?: string[]): SyncTreeTrainingNode {
	const finishedReason = training.finishedReason ?? undefined;
	const finishedAt = training.finishedAt ?? undefined;

	return {
		...toRow(training),
		status: training.status,
		...(undefined === finishedReason ? {} : { finishedReason }),
		...(undefined === finishedAt ? {} : { finishedAt: toIsoDate(finishedAt) }),
		...(undefined === set ? {} : { set }),
	};
}

function toCycleNode(cycle: TrainingCycle, since?: Date): SyncTreeCycleNode {
	return {
		...toRow(cycle),
		index: cycle.index,
		status: cycle.status,
		...(movedSince(cycle, since) ? { order: cycle.order } : {}),
	};
}

function toDealtNode(row: TrainingCalibrationPuzzle): SyncTreeDealtNode {
	return { ...toRow(row), lichessId: row.puzzle.lichessId, position: row.position };
}

function toDateString(endDate: Date | string): string {
	return toIsoDate(endDate).slice(0, 10);
}

function groupBy<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
	const groups = new Map<string, T[]>();

	for (const row of rows) {
		const group = groups.get(key(row));

		if (undefined === group) {
			groups.set(key(row), [row]);
		} else {
			group.push(row);
		}
	}

	return groups;
}
