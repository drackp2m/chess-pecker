import { Injectable, inject } from '@angular/core';
import type { SetTrainingGoalRequest } from '@chesspecker/api-definitions';

import { TrainingGoalRow } from '@app/repository/definition/training-schema.interface';
import { LocalKeyRepository } from '@app/repository/local-key.repository';
import { TrainingRepository } from '@app/repository/training.repository';
import { born } from '@app/util/sync/local-record';

@Injectable({
	providedIn: 'root',
})
export class SetTrainingGoalUseCase {
	private readonly repository = inject(TrainingRepository);
	private readonly keys = inject(LocalKeyRepository);

	async execute(uuid: string, goal: SetTrainingGoalRequest): Promise<TrainingGoalRow> {
		const trainingUuid = await this.keys.getCurrentKey('training', uuid);
		const now = new Date();

		return this.repository.upsert(
			'trainingGoal',
			born<TrainingGoalRow>({
				uuid: crypto.randomUUID(),
				trainingUuid,
				createdAt: now,
				updatedAt: now,
				...(undefined === goal.puzzlesPerDay ? {} : { puzzlesPerDay: goal.puzzlesPerDay }),
				...(undefined === goal.endDate ? {} : { endDate: goal.endDate }),
			}),
		);
	}
}
