import { Injectable, inject } from '@angular/core';
import type { CalibrationRoundKind } from '@chesspecker/api-definitions';

import { I18n, i18nRef } from '@app/i18n';
import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import {
	CalibrationPuzzleRow,
	CalibrationRoundRow,
} from '@app/repository/definition/training-schema.interface';
import { LocalKeyRepository } from '@app/repository/local-key.repository';
import { TrainingRepository } from '@app/repository/training.repository';
import { LocalFailureError } from '@app/util/local-failure-error';
import { ratingBucketCeiling } from '@app/util/rating-bucket';
import { born } from '@app/util/sync/local-record';
import { resolveNextRound, roundPuzzleCount } from '@app/util/training/calibration-plan';
import { assertCanOpenRound } from '@app/util/training/calibration-round';

export interface CalibrationRoundStart {
	readonly round: CalibrationRoundRow;
	readonly puzzles: readonly PuzzleRow[];
}

@Injectable({
	providedIn: 'root',
})
export class CreateCalibrationRoundUseCase {
	private readonly repository = inject(TrainingRepository);
	private readonly keys = inject(LocalKeyRepository);

	async execute(uuid: string): Promise<CalibrationRoundStart> {
		const trainingUuid = await this.keys.getCurrentKey('training', uuid);
		const rounds = await this.repository.listRounds(trainingUuid);

		assertCanOpenRound(await this.repository.find('training', trainingUuid), rounds);

		const { kind, rating } = resolveNextRound(rounds);
		const puzzles = await this.dealPuzzles(kind, rating);
		const round = await this.repository.upsert(
			'calibrationRound',
			this.toRoundRow(trainingUuid, rounds.length + 1, kind, rating),
		);

		await this.repository.upsertMany('calibrationPuzzle', this.toDealtRows(round, puzzles));

		return { round, puzzles };
	}

	private async dealPuzzles(
		kind: CalibrationRoundKind,
		rating: number,
	): Promise<readonly PuzzleRow[]> {
		const size = roundPuzzleCount(kind);
		const puzzles = await this.repository.listRandomByRating(
			rating,
			ratingBucketCeiling(rating),
			size,
		);

		if (puzzles.length < size) {
			throw new LocalFailureError(
				i18nRef(I18n.common.CATALOG_EMPTY),
				'Not enough local puzzles in that rating band',
			);
		}

		return puzzles;
	}

	private toRoundRow(
		trainingUuid: string,
		index: number,
		kind: CalibrationRoundKind,
		rating: number,
	): CalibrationRoundRow {
		const now = new Date();

		return born<CalibrationRoundRow>({
			uuid: crypto.randomUUID(),
			trainingUuid,
			index,
			kind,
			rating,
			outcome: 'pending',
			createdAt: now,
			updatedAt: now,
		});
	}

	private toDealtRows(
		round: CalibrationRoundRow,
		puzzles: readonly PuzzleRow[],
	): CalibrationPuzzleRow[] {
		const now = new Date();

		return puzzles.map((puzzle, position) =>
			born<CalibrationPuzzleRow>({
				uuid: crypto.randomUUID(),
				roundUuid: round.uuid,
				lichessId: puzzle.lichessId,
				position,
				createdAt: now,
				updatedAt: now,
			}),
		);
	}
}
