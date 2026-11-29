import { Injectable, inject } from '@angular/core';

import {
	CycleItemRow,
	TrainingCycleRow,
	TrainingPuzzleRow,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';
import { LocalKeyRepository } from '@app/repository/local-key.repository';
import { TrainingRepository } from '@app/repository/training.repository';
import { OrderCycleUseCase } from '@app/use-case/order-cycle.use-case';
import { born, touch } from '@app/util/sync/local-record';
import { assertCanStartCycle, assertSetReplicated } from '@app/util/training/cycle-start';

@Injectable({
	providedIn: 'root',
})
export class StartCycleUseCase {
	private readonly repository = inject(TrainingRepository);
	private readonly keys = inject(LocalKeyRepository);
	private readonly orderCycleUseCase = inject(OrderCycleUseCase);

	async execute(uuid: string): Promise<TrainingCycleRow> {
		const trainingUuid = await this.keys.getCurrentKey('training', uuid);
		const training = await this.repository.find('training', trainingUuid);
		const cycles = await this.repository.listCycles(trainingUuid);
		const goal = await this.repository.findCurrentGoal(trainingUuid);

		assertCanStartCycle(training, cycles, undefined !== goal);

		const set = await this.repository.listSet(trainingUuid);
		const last = cycles.at(-1);

		assertSetReplicated(last, set.length);

		const cycle = this.newCycle(trainingUuid, cycles.length + 1, set.length);
		const order = await this.orderCycleUseCase.execute(set, last);

		await this.openCycle(training, cycle, this.toItemRows(cycle, order));

		return cycle;
	}

	private newCycle(trainingUuid: string, index: number, expectedItems: number): TrainingCycleRow {
		const now = new Date();

		return born<TrainingCycleRow>({
			uuid: crypto.randomUUID(),
			trainingUuid,
			index,
			status: 'running',
			expectedItems,
			createdAt: now,
			updatedAt: now,
		});
	}

	/**
	 * The cycle, its slots and the training status commit together. Split apart, a crash
	 * between the first two leaves a cycle with no slots, which blocks like a truncated one.
	 */
	private async openCycle(
		training: TrainingRow,
		cycle: TrainingCycleRow,
		items: readonly CycleItemRow[],
	): Promise<void> {
		await this.repository.transaction(
			['cycle', 'cycleItem', 'training'],
			'readwrite',
			async (transaction) => {
				const slots = transaction.table('cycleItem');

				await transaction.table('cycle').upsert(cycle);
				await Promise.all(items.map((item) => slots.upsert(item)));

				if ('running' !== training.status) {
					await transaction
						.table('training')
						.upsert(touch<TrainingRow>({ ...training, status: 'running' }));
				}
			},
		);
	}

	private toItemRows(cycle: TrainingCycleRow, set: readonly TrainingPuzzleRow[]): CycleItemRow[] {
		const now = new Date();

		return set.map((trainingPuzzle, position) =>
			born<CycleItemRow>({
				uuid: crypto.randomUUID(),
				cycleUuid: cycle.uuid,
				trainingPuzzleUuid: trainingPuzzle.uuid,
				lichessId: trainingPuzzle.lichessId,
				position,
				createdAt: now,
				updatedAt: now,
			}),
		);
	}
}
