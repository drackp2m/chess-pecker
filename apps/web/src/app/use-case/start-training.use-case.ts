import { Injectable, inject } from '@angular/core';

import { TrainingRow } from '@app/repository/definition/training-schema.interface';
import { TrainingRepository } from '@app/repository/training.repository';
import { AssertCatalogDownloadedUseCase } from '@app/use-case/assert-catalog-downloaded.use-case';
import { born } from '@app/util/sync/local-record';

@Injectable({
	providedIn: 'root',
})
export class StartTrainingUseCase {
	private readonly repository = inject(TrainingRepository);
	private readonly assertCatalogDownloadedUseCase = inject(AssertCatalogDownloadedUseCase);

	async execute(): Promise<TrainingRow> {
		await this.assertCatalogDownloadedUseCase.execute();

		if (undefined !== (await this.repository.findActiveTraining())) {
			throw new Error('A training is already in progress');
		}

		const now = new Date();

		return this.repository.upsert(
			'training',
			born<TrainingRow>({
				uuid: crypto.randomUUID(),
				status: 'calibrating',
				createdAt: now,
				updatedAt: now,
			}),
		);
	}
}
