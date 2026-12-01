import { Injectable, inject } from '@angular/core';

import {
	TrainingCycleRow,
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

		const set = training.set ?? [];
		const puzzles = await this.repository.listPuzzles(set);

		assertSetReplicated(set, puzzles);

		const order = await this.orderCycleUseCase.execute(puzzles, cycles.at(-1));
		const cycle = this.newCycle(trainingUuid, cycles.length + 1, order);

		await this.openCycle(training, cycle);

		return cycle;
	}

	private newCycle(
		trainingUuid: string,
		index: number,
		order: readonly string[],
	): TrainingCycleRow {
		const now = new Date();

		return born<TrainingCycleRow>({
			uuid: crypto.randomUUID(),
			trainingUuid,
			index,
			status: 'running',
			order,
			createdAt: now,
			updatedAt: now,
		});
	}

	private async openCycle(training: TrainingRow, cycle: TrainingCycleRow): Promise<void> {
		await this.repository.transaction(['cycle', 'training'], 'readwrite', async (transaction) => {
			await transaction.table('cycle').upsert(cycle);

			if ('running' !== training.status) {
				await transaction
					.table('training')
					.upsert(touch<TrainingRow>({ ...training, status: 'running' }));
			}
		});
	}
}
