import { Injectable, inject } from '@angular/core';
import type { CalibrationRoundOutcome } from '@chesspecker/api-definitions';

import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { CalibrationRoundRow } from '@app/repository/definition/training-schema.interface';
import { LocalKeyRepository } from '@app/repository/local-key.repository';
import { PuzzleAttemptRepository } from '@app/repository/puzzle-attempt.repository';
import { TrainingRepository } from '@app/repository/training.repository';
import { touch } from '@app/util/sync/local-record';
import { resolveRoundOutcome } from '@app/util/training/calibration-plan';

@Injectable({
	providedIn: 'root',
})
export class CloseCalibrationRoundUseCase {
	private readonly repository = inject(TrainingRepository);
	private readonly attempts = inject(PuzzleAttemptRepository);
	private readonly keys = inject(LocalKeyRepository);

	async execute(uuid: string): Promise<CalibrationRoundOutcome> {
		const roundUuid = await this.keys.getCurrentKey('calibrationRound', uuid);
		const round = await this.repository.find('calibrationRound', roundUuid);

		if (undefined === round) {
			throw new Error('Unknown calibration round');
		}

		if ('pending' !== round.outcome) {
			return round.outcome;
		}

		const dealt = await this.repository.listDealt(roundUuid);
		const attempts = await this.attempts.listRoundAttempts(round);

		if (attempts.length < dealt.length) {
			return 'pending';
		}

		return this.close(round, attempts);
	}

	private async close(
		round: CalibrationRoundRow,
		attempts: readonly AttemptRow[],
	): Promise<CalibrationRoundOutcome> {
		const rounds = await this.repository.listRounds(round.trainingUuid);
		const outcome = resolveRoundOutcome(
			round,
			attempts,
			rounds.filter((other) => other.uuid !== round.uuid),
		);

		await this.repository.upsert(
			'calibrationRound',
			touch<CalibrationRoundRow>({ ...round, outcome }),
		);

		if ('accept' === outcome) {
			await this.repository.updateTrainingStatus(round.trainingUuid, 'planning');
		}

		return outcome;
	}
}
