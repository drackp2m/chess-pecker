import { Injectable, inject } from '@angular/core';
import type { SyncPartialCycle } from '@chesspecker/api-definitions';

import { TrainingRepository } from '@app/repository/training.repository';

/**
 * What the server says a cycle should hold, when it is more than this device believed.
 * Without it a truncation living only in the cloud stays invisible here until the download
 * happens to bring the short cycle down. The number is the server's own, so the row is not
 * marked pending: pushing it back would only tell the server what it just said.
 */
@Injectable({
	providedIn: 'root',
})
export class DeclarePartialCyclesUseCase {
	private readonly repository = inject(TrainingRepository);

	async execute(partial: readonly SyncPartialCycle[]): Promise<number> {
		let declared = 0;

		for (const entry of partial) {
			const cycle = await this.repository.find('cycle', entry.uuid);

			if (undefined === cycle || entry.itemCount <= (cycle.expectedItems ?? 0)) {
				continue;
			}

			await this.repository.upsert('cycle', { ...cycle, expectedItems: entry.itemCount });
			declared++;
		}

		return declared;
	}
}
