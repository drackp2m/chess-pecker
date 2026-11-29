import { Injectable, inject } from '@angular/core';

import { I18n, i18nRef } from '@app/i18n';
import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import { TrainingPuzzleRow } from '@app/repository/definition/training-schema.interface';
import { LocalKeyRepository } from '@app/repository/local-key.repository';
import { TrainingRepository } from '@app/repository/training.repository';
import { AssertCatalogDownloadedUseCase } from '@app/use-case/assert-catalog-downloaded.use-case';
import { LocalFailureError } from '@app/util/local-failure-error';
import { clampRatingBucket, ratingBucketCeiling } from '@app/util/rating-bucket';
import { born } from '@app/util/sync/local-record';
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
		const accepted = await this.repository.findAcceptedRound(trainingUuid);

		assertCanSelectSet(
			await this.repository.find('training', trainingUuid),
			await this.repository.countSet(trainingUuid),
			accepted,
		);

		const puzzles = await this.sampleBand(accepted.rating, size);

		if (0 === puzzles.length) {
			throw new LocalFailureError(
				i18nRef(I18n.common.CATALOG_EMPTY),
				'Not enough local puzzles in that rating band',
			);
		}

		await this.repository.upsertMany('trainingPuzzle', this.toSetRows(trainingUuid, puzzles));

		return puzzles.length;
	}

	private async sampleBand(rating: number, size: number): Promise<readonly PuzzleRow[]> {
		const bucket = clampRatingBucket(rating);

		return this.repository.listRandomByRating(bucket, ratingBucketCeiling(bucket), size);
	}

	private toSetRows(trainingUuid: string, puzzles: readonly PuzzleRow[]): TrainingPuzzleRow[] {
		const now = new Date();

		return puzzles.map((puzzle) =>
			born<TrainingPuzzleRow>({
				uuid: crypto.randomUUID(),
				trainingUuid,
				lichessId: puzzle.lichessId,
				rating: puzzle.rating,
				createdAt: now,
				updatedAt: now,
			}),
		);
	}
}
