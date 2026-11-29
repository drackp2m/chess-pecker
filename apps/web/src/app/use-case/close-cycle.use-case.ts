import { Injectable, inject } from '@angular/core';

import { TrainingPolicy } from '@app/definition/training-policy.constant';
import { TrainingCycleRow } from '@app/repository/definition/training-schema.interface';
import { LocalKeyRepository } from '@app/repository/local-key.repository';
import { PuzzleAttemptRepository } from '@app/repository/puzzle-attempt.repository';
import { TrainingRepository } from '@app/repository/training.repository';
import { touch } from '@app/util/sync/local-record';
import { isCyclePlayed } from '@app/util/training/cycle-play';
import { toFinishedTraining } from '@app/util/training/training-status';
import { isWholeCycle } from '@app/util/training/whole-cycle';

@Injectable({
	providedIn: 'root',
})
export class CloseCycleUseCase {
	private readonly repository = inject(TrainingRepository);
	private readonly attempts = inject(PuzzleAttemptRepository);
	private readonly keys = inject(LocalKeyRepository);

	async execute(trainingKey: string, cycleKey: string): Promise<boolean> {
		const trainingUuid = await this.keys.getCurrentKey('training', trainingKey);
		const cycleUuid = await this.keys.getCurrentKey('cycle', cycleKey);
		const cycle = await this.repository.find('cycle', cycleUuid);

		if ('running' !== cycle?.status) {
			return undefined !== cycle;
		}

		const items = await this.repository.listItems(cycleUuid);

		if (!isWholeCycle(cycle, items, await this.repository.countSet(trainingUuid))) {
			return false;
		}

		if (!isCyclePlayed(items, await this.attempts.listCycleAttempts(trainingUuid))) {
			return false;
		}

		await this.finish(trainingUuid, cycle);

		return true;
	}

	private async finish(trainingUuid: string, cycle: TrainingCycleRow): Promise<void> {
		await this.repository.upsert(
			'cycle',
			touch<TrainingCycleRow>({ ...cycle, status: 'finished' }),
		);

		if (TrainingPolicy.maxCycles <= cycle.index) {
			await this.repository.update('training', trainingUuid, (current) =>
				toFinishedTraining(current, 'finished', 'max-cycles'),
			);
		}
	}
}
