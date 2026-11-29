import { Injectable, inject } from '@angular/core';

import { LocalKeyRepository } from '@app/repository/local-key.repository';
import { TrainingRepository } from '@app/repository/training.repository';
import { expectedCycleItems } from '@app/util/training/whole-cycle';

export interface PartialCycle {
	readonly uuid: string;
	readonly index: number;
	readonly itemCount: number;
	readonly storedItems: number;
	/** A set still coming down cannot fill the gaps: the cycle waits rather than repairs. */
	readonly canRepair: boolean;
}

@Injectable({
	providedIn: 'root',
})
export class ListPartialCyclesUseCase {
	private readonly repository = inject(TrainingRepository);
	private readonly keys = inject(LocalKeyRepository);

	async execute(uuid: string): Promise<readonly PartialCycle[]> {
		const trainingUuid = await this.keys.getCurrentKey('training', uuid);
		const setSize = await this.repository.countSet(trainingUuid);

		if (0 === setSize) {
			return [];
		}

		const partial: PartialCycle[] = [];

		for (const cycle of await this.repository.listCycles(trainingUuid)) {
			const storedItems = await this.repository.countItems(cycle.uuid);
			const itemCount = expectedCycleItems(cycle, setSize);

			if (storedItems < itemCount) {
				partial.push({
					uuid: cycle.uuid,
					index: cycle.index,
					itemCount,
					storedItems,
					canRepair: itemCount <= setSize,
				});
			}
		}

		return partial;
	}
}
