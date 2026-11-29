import { Injectable, inject } from '@angular/core';

import {
	TrainingCycleRow,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';
import { LocalKeyRepository } from '@app/repository/local-key.repository';
import { TrainingRepository } from '@app/repository/training.repository';
import { touch } from '@app/util/sync/local-record';
import { toFinishedTraining } from '@app/util/training/training-status';

@Injectable({
	providedIn: 'root',
})
export class CancelTrainingUseCase {
	private readonly repository = inject(TrainingRepository);
	private readonly keys = inject(LocalKeyRepository);

	async execute(uuid: string): Promise<TrainingRow | undefined> {
		const trainingUuid = await this.keys.getCurrentKey('training', uuid);
		const running = await this.repository.findRunningCycle(trainingUuid);

		if (undefined !== running) {
			await this.repository.upsert(
				'cycle',
				touch<TrainingCycleRow>({ ...running, status: 'cancelled' }),
			);
		}

		return this.repository.update('training', trainingUuid, (training) =>
			toFinishedTraining(training, 'cancelled', 'cancelled'),
		);
	}
}
