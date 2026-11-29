import { Injectable, inject } from '@angular/core';

import {
	CycleItemRow,
	TrainingCycleRow,
	TrainingPuzzleRow,
} from '@app/repository/definition/training-schema.interface';
import { LocalKeyRepository } from '@app/repository/local-key.repository';
import { TrainingRepository } from '@app/repository/training.repository';
import { born, touch } from '@app/util/sync/local-record';
import {
	CyclePlacement,
	listFreePositions,
	listUnplaced,
	planCycleRepair,
} from '@app/util/training/cycle-repair';
import { expectedCycleItems } from '@app/util/training/whole-cycle';

export interface CycleRepair {
	readonly cycleUuid: string;
	readonly expectedItems: number;
	readonly storedItems: number;
	readonly restoredItems: number;
}

@Injectable({
	providedIn: 'root',
})
export class RepairCycleUseCase {
	private readonly repository = inject(TrainingRepository);
	private readonly keys = inject(LocalKeyRepository);

	async execute(uuid: string): Promise<CycleRepair> {
		const cycleUuid = await this.keys.getCurrentKey('cycle', uuid);
		const cycle = await this.repository.find('cycle', cycleUuid);

		if (undefined === cycle) {
			throw new Error('The cycle is missing from this device');
		}

		const set = await this.repository.listSet(cycle.trainingUuid);
		const items = await this.repository.listItems(cycleUuid);
		const expectedItems = expectedCycleItems(cycle, set.length);

		if (set.length < expectedItems) {
			throw new Error('The set is not fully replicated on this device');
		}

		await this.assertNothingElseRunning(cycle);

		const placements = planCycleRepair(
			listUnplaced(set, items),
			listFreePositions(expectedItems, items),
		);
		const rows = this.toItemRows(cycle, placements);

		if (0 < rows.length) {
			await this.save(cycle, expectedItems, rows);
		}

		return { cycleUuid, expectedItems, storedItems: items.length, restoredItems: rows.length };
	}

	private async assertNothingElseRunning(cycle: TrainingCycleRow): Promise<void> {
		const running = await this.repository.findRunningCycle(cycle.trainingUuid);

		if (undefined !== running && running.uuid !== cycle.uuid) {
			throw new Error('Another cycle is in progress');
		}
	}

	private toItemRows(
		cycle: TrainingCycleRow,
		placements: readonly CyclePlacement<TrainingPuzzleRow>[],
	): CycleItemRow[] {
		const now = new Date();

		return placements.map(({ item, position }) =>
			born<CycleItemRow>({
				uuid: crypto.randomUUID(),
				cycleUuid: cycle.uuid,
				trainingPuzzleUuid: item.uuid,
				lichessId: item.lichessId,
				position,
				createdAt: now,
				updatedAt: now,
			}),
		);
	}

	private async save(
		cycle: TrainingCycleRow,
		expectedItems: number,
		rows: readonly CycleItemRow[],
	): Promise<void> {
		await this.repository.transaction(['cycleItem', 'cycle'], 'readwrite', async (transaction) => {
			const slots = transaction.table('cycleItem');

			await Promise.all(rows.map((row) => slots.upsert(row)));
			await transaction
				.table('cycle')
				.upsert(touch<TrainingCycleRow>({ ...cycle, status: 'running', expectedItems }));
		});
	}
}
