import { Injectable, inject } from '@angular/core';

import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import { TrainingCycleRow } from '@app/repository/definition/training-schema.interface';
import { LocalKeyRepository } from '@app/repository/local-key.repository';
import { PuzzleAttemptRepository } from '@app/repository/puzzle-attempt.repository';
import { TrainingRepository } from '@app/repository/training.repository';
import { findUnplayedPosition } from '@app/util/training/cycle-play';

export interface CycleSlot {
	readonly cycle: TrainingCycleRow;
	readonly position: number;
	readonly puzzle: PuzzleRow;
}

@Injectable({
	providedIn: 'root',
})
export class GetNextCycleItemUseCase {
	private readonly repository = inject(TrainingRepository);
	private readonly attempts = inject(PuzzleAttemptRepository);
	private readonly keys = inject(LocalKeyRepository);

	async execute(uuid: string): Promise<CycleSlot | undefined> {
		const trainingUuid = await this.keys.getCurrentKey('training', uuid);
		const cycle = await this.repository.findRunningCycle(trainingUuid);

		if (undefined === cycle) {
			throw new Error('There is no cycle in progress');
		}

		const played = await this.attempts.listCycleAttempts(cycle.uuid);
		const position = findUnplayedPosition(cycle, played);

		if (undefined === position) {
			return undefined;
		}

		const lichessId = cycle.order[position];
		const puzzle =
			undefined === lichessId ? undefined : await this.repository.find('puzzle', lichessId);

		if (undefined === puzzle) {
			throw new Error('The next exercise is missing from the local catalog');
		}

		return { cycle, position, puzzle };
	}
}
