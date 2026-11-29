import { Injectable } from '@angular/core';
import type { TrainingStatus } from '@chesspecker/api-definitions';

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import {
	CalibrationPuzzleRow,
	CalibrationRoundRow,
	CycleItemRow,
	TrainingCycleRow,
	TrainingGoalRow,
	TrainingPuzzleRow,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';
import { GenericRepository } from '@app/repository/generic.repository';
import { currentKey } from '@app/repository/local-key.repository';
import { shuffle } from '@app/util/shuffle';
import { touch } from '@app/util/sync/local-record';
import { pendingTrainings } from '@app/util/sync/tree-owners';
import { isActiveTraining } from '@app/util/training/training-status';

const byCreatedAt = (left: { createdAt: Date }, right: { createdAt: Date }): number =>
	left.createdAt.getTime() - right.createdAt.getTime();

const byCreatedAtDesc = (left: { createdAt: Date }, right: { createdAt: Date }): number =>
	right.createdAt.getTime() - left.createdAt.getTime();

const byIndex = (left: { index: number }, right: { index: number }): number =>
	left.index - right.index;

const byPosition = (left: { position: number }, right: { position: number }): number =>
	left.position - right.position;

@Injectable({
	providedIn: 'root',
})
export class TrainingRepository extends GenericRepository<AppSchema> {
	async countByRating(ratingMin: number, ratingMax: number): Promise<number> {
		return this.countBy('puzzle', 'rating', IDBKeyRange.bound(ratingMin, ratingMax));
	}

	async listRandomByRating(
		ratingMin: number,
		ratingMax: number,
		limit: number,
	): Promise<PuzzleRow[]> {
		if (0 >= limit) {
			return [];
		}

		const rows = await this.listBy('puzzle', 'rating', IDBKeyRange.bound(ratingMin, ratingMax));

		return shuffle(rows.filter((row) => undefined !== row.uuid)).slice(0, limit);
	}

	async listPuzzles(lichessIds: readonly string[]): Promise<PuzzleRow[]> {
		const rows = await this.transaction(['puzzle'], 'readonly', (transaction) => {
			const puzzles = transaction.table('puzzle');

			return Promise.all(lichessIds.map((lichessId) => puzzles.find(lichessId)));
		});

		return rows.filter((row): row is PuzzleRow => undefined !== row);
	}

	/** The trainings with something to push, read straight off the pending index. */
	async listPendingUuids(): Promise<readonly string[]> {
		return this.transaction([...SYNC_ENTITIES], 'readonly', (transaction) =>
			pendingTrainings(transaction),
		);
	}

	async listTrainings(): Promise<readonly TrainingRow[]> {
		const rows = await this.list('training');

		return rows.sort(byCreatedAtDesc);
	}

	async findActiveTraining(): Promise<TrainingRow | undefined> {
		return (await this.listTrainings()).find((training) => isActiveTraining(training));
	}

	async updateTrainingStatus(
		uuid: string,
		status: TrainingStatus,
	): Promise<TrainingRow | undefined> {
		return this.transaction(['training'], 'readwrite', async (transaction) => {
			const trainings = transaction.table('training');
			const training = await trainings.find(uuid);

			if (undefined === training || status === training.status) {
				return training;
			}

			return trainings.upsert(touch({ ...training, status }));
		});
	}

	async listGoals(trainingUuid: string): Promise<readonly TrainingGoalRow[]> {
		const rows = await this.listBy('trainingGoal', 'trainingUuid', trainingUuid);

		return rows.sort(byCreatedAt);
	}

	async findCurrentGoal(trainingUuid: string): Promise<TrainingGoalRow | undefined> {
		return (await this.listGoals(trainingUuid)).at(-1);
	}

	async listRounds(trainingUuid: string): Promise<readonly CalibrationRoundRow[]> {
		const rows = await this.transaction(
			['training', 'calibrationRound'],
			'readonly',
			async (transaction) => {
				const current = await currentKey(transaction, 'training', trainingUuid);

				return transaction.table('calibrationRound').listBy('trainingUuid', current);
			},
		);

		return rows.sort(byIndex);
	}

	async findAcceptedRound(trainingUuid: string): Promise<CalibrationRoundRow | undefined> {
		return (await this.listRounds(trainingUuid)).find((round) => 'accept' === round.outcome);
	}

	async listDealt(roundUuid: string): Promise<readonly CalibrationPuzzleRow[]> {
		const rows = await this.listBy('calibrationPuzzle', 'roundUuid', roundUuid);

		return rows.sort(byPosition);
	}

	async listSet(trainingUuid: string): Promise<readonly TrainingPuzzleRow[]> {
		return this.listBy('trainingPuzzle', 'trainingUuid', trainingUuid);
	}

	async countSet(trainingUuid: string): Promise<number> {
		return this.countBy('trainingPuzzle', 'trainingUuid', trainingUuid);
	}

	async listCycles(trainingUuid: string): Promise<readonly TrainingCycleRow[]> {
		const rows = await this.listBy('cycle', 'trainingUuid', trainingUuid);

		return rows.sort(byIndex);
	}

	async findRunningCycle(trainingUuid: string): Promise<TrainingCycleRow | undefined> {
		return (await this.listCycles(trainingUuid)).find((cycle) => 'running' === cycle.status);
	}

	async listItems(cycleUuid: string): Promise<readonly CycleItemRow[]> {
		const rows = await this.listBy('cycleItem', 'cycleUuid', cycleUuid);

		return rows.sort(byPosition);
	}

	async countItems(cycleUuid: string): Promise<number> {
		return this.countBy('cycleItem', 'cycleUuid', cycleUuid);
	}
}
