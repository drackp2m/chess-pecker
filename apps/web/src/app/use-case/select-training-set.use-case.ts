import { Injectable, inject } from '@angular/core';

import { I18n, i18nRef } from '@app/i18n';
import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import { TrainingRow } from '@app/repository/definition/training-schema.interface';
import { LocalKeyRepository } from '@app/repository/local-key.repository';
import { TrainingRepository } from '@app/repository/training.repository';
import { AssertCatalogDownloadedUseCase } from '@app/use-case/assert-catalog-downloaded.use-case';
import { LocalFailureError } from '@app/util/local-failure-error';
import { clampRatingBucket, ratingBucketCeiling } from '@app/util/rating-bucket';
import { touch } from '@app/util/sync/local-record';
import { assertCanSelectSet } from '@app/util/training/cycle-start';

@Injectable({
	providedIn: 'root',
})
export class SelectTrainingSetUseCase {
	private readonly repository = inject(TrainingRepository);
	private readonly keys = inject(LocalKeyRepository);
	private readonly assertCatalogDownloadedUseCase = inject(AssertCatalogDownloadedUseCase);

	async execute(uuid: string, size: number): Promise<number> {
		await this.assertCatalogDownloadedUseCase.execute();

		const trainingUuid = await this.keys.getCurrentKey('training', uuid);
		const training = await this.repository.find('training', trainingUuid);
		const accepted = await this.repository.findAcceptedRound(trainingUuid);

		assertCanSelectSet(training, training?.set?.length ?? 0, accepted);

		const puzzles = await this.sampleBand(accepted.rating, size);

		if (0 === puzzles.length) {
			throw new LocalFailureError(
				i18nRef(I18n.common.CATALOG_EMPTY),
				'Not enough local puzzles in that rating band',
			);
		}

		const set = puzzles.map((puzzle) => puzzle.lichessId);

		await this.repository.update('training', trainingUuid, (current) =>
			touch<TrainingRow>({ ...current, set }),
		);

		return set.length;
	}

	private async sampleBand(rating: number, size: number): Promise<readonly PuzzleRow[]> {
		const bucket = clampRatingBucket(rating);

		return this.repository.listRandomByRating(bucket, ratingBucketCeiling(bucket), size);
	}
}
