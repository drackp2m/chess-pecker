import { Injectable, inject } from '@angular/core';

import { I18n, i18nRef } from '@app/i18n';
import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import {
	CycleItemRow,
	TrainingCycleRow,
} from '@app/repository/definition/training-schema.interface';
import { LocalKeyRepository } from '@app/repository/local-key.repository';
import { PuzzleAttemptRepository } from '@app/repository/puzzle-attempt.repository';
import { TrainingRepository } from '@app/repository/training.repository';
import { LocalFailureError } from '@app/util/local-failure-error';
import { findUnplayedItem } from '@app/util/training/cycle-play';
import { isWholeCycle } from '@app/util/training/whole-cycle';

export interface CycleSlot {
	readonly cycle: TrainingCycleRow;
	readonly item: CycleItemRow;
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

		const items = await this.repository.listItems(cycle.uuid);

		if (!isWholeCycle(cycle, items, await this.repository.countSet(trainingUuid))) {
			throw new LocalFailureError(
				i18nRef(I18n.training.CYCLE_NEEDS_REPAIR),
				'The cycle is missing slots on this device and has to be repaired',
			);
		}

		const item = findUnplayedItem(items, await this.attempts.listCycleAttempts(trainingUuid));

		if (undefined === item) {
			return undefined;
		}

		const puzzle = await this.repository.find('puzzle', item.lichessId);

		if (undefined === puzzle) {
			throw new Error('The next exercise is missing from the local catalog');
		}

		return { cycle, item, puzzle };
	}
}
