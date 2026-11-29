import { Injectable, inject } from '@angular/core';

import { TrainingRow } from '@app/repository/definition/training-schema.interface';
import { LocalKeyRepository } from '@app/repository/local-key.repository';
import { TrainingRepository } from '@app/repository/training.repository';
import { GetTrainingProgressUseCase } from '@app/use-case/get-training-progress.use-case';
import { resolveFinishReason, toFinishedTraining } from '@app/util/training/training-status';

@Injectable({
	providedIn: 'root',
})
export class FinishTrainingUseCase {
	private readonly repository = inject(TrainingRepository);
	private readonly keys = inject(LocalKeyRepository);
	private readonly getTrainingProgressUseCase = inject(GetTrainingProgressUseCase);

	async execute(uuid: string): Promise<TrainingRow | undefined> {
		const trainingUuid = await this.keys.getCurrentKey('training', uuid);
		const progress = await this.getTrainingProgressUseCase.execute(trainingUuid);
		const reason = resolveFinishReason(progress);

		return this.repository.update('training', trainingUuid, (training) =>
			toFinishedTraining(training, 'finished', reason),
		);
	}
}
