import { Inject, Injectable } from '@nestjs/common';

import { toIsoDate } from '../../../shared/util/to-iso-date';
import { Puzzle } from '../../puzzle/puzzle.entity';
import { PuzzleRepository } from '../../puzzle/puzzle.repository';
import { TrainingCalibrationRound } from '../../training/training-calibration-round.entity';
import { TrainingCalibrationRoundRepository } from '../../training/training-calibration-round.repository';
import { TrainingCycle } from '../../training/training-cycle.entity';
import { TrainingCycleRepository } from '../../training/training-cycle.repository';
import { TrainingGoalRepository } from '../../training/training-goal.repository';
import { Training } from '../../training/training.entity';
import {
	SyncTrainingTree,
	SyncTreeCycleNode,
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
		@Inject(TrainingCycleRepository)
		private readonly trainingCycleRepository: TrainingCycleRepository,
		@Inject(PuzzleRepository)
		private readonly puzzleRepository: PuzzleRepository,
	) {}

	async execute(training: Training, since?: Date): Promise<SyncTrainingTree> {
		const uuid = training.uuid;
		const set = movedSince(training, since) ? (training.set ?? undefined) : undefined;
		const rounds = await this.calibrationRoundRepository.getManyByTraining(uuid);
		const cycles = await this.trainingCycleRepository.getManyByTraining(uuid);
		const roundNodes = rounds.map((round) => toRoundNode(round, since));

		return {
			training: toTrainingNode(training, set),
			goals: await this.goalNodes(uuid),
			rounds: roundNodes,
			cycles: cycles.map((cycle) => toCycleNode(cycle, since)),
			puzzles: await this.collectPuzzles([
				...(set ?? []),
				...roundNodes.flatMap((round) => round.dealt ?? []),
			]),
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

	private async collectPuzzles(lichessIds: readonly string[]): Promise<Puzzle[]> {
		return this.puzzleRepository.getManyByLichessIds([...new Set(lichessIds)]);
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

function toRoundNode(round: TrainingCalibrationRound, since?: Date): SyncTreeRoundNode {
	return {
		...toRow(round),
		index: round.index,
		kind: round.kind,
		rating: round.rating,
		outcome: round.outcome,
		...(movedSince(round, since) ? { dealt: round.dealt } : {}),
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

function toDateString(endDate: Date | string): string {
	return toIsoDate(endDate).slice(0, 10);
}
