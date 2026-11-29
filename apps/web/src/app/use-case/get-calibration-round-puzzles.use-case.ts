import { Injectable, inject } from '@angular/core';

import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import { LocalKeyRepository } from '@app/repository/local-key.repository';
import { PuzzleAttemptRepository } from '@app/repository/puzzle-attempt.repository';
import { TrainingRepository } from '@app/repository/training.repository';
import { listUnplayedDealt } from '@app/util/training/calibration-round';

export interface CalibrationRoundPuzzles {
	readonly total: number;
	readonly attempted: number;
	readonly puzzles: readonly PuzzleRow[];
}

@Injectable({
	providedIn: 'root',
})
export class GetCalibrationRoundPuzzlesUseCase {
	private readonly repository = inject(TrainingRepository);
	private readonly attempts = inject(PuzzleAttemptRepository);
	private readonly keys = inject(LocalKeyRepository);

	async execute(uuid: string): Promise<CalibrationRoundPuzzles> {
		const roundUuid = await this.keys.getCurrentKey('calibrationRound', uuid);
		const round = await this.repository.find('calibrationRound', roundUuid);

		if (undefined === round) {
			throw new Error('Unknown calibration round');
		}

		const dealt = await this.repository.listDealt(roundUuid);
		const pending = listUnplayedDealt(dealt, await this.attempts.listRoundAttempts(round));

		return {
			total: dealt.length,
			attempted: dealt.length - pending.length,
			puzzles: await this.repository.listPuzzles(pending.map((row) => row.lichessId)),
		};
	}
}
