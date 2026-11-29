import { Injectable, inject } from '@angular/core';

import { TrainingRepository } from '@app/repository/training.repository';
import { ListPartialCyclesUseCase } from '@app/use-case/list-partial-cycles.use-case';
import { CycleRepair, RepairCycleUseCase } from '@app/use-case/repair-cycle.use-case';
import { isActiveTraining } from '@app/util/training/training-status';

@Injectable({
	providedIn: 'root',
})
export class RepairAllCyclesUseCase {
	private readonly repository = inject(TrainingRepository);
	private readonly listPartialCyclesUseCase = inject(ListPartialCyclesUseCase);
	private readonly repairCycleUseCase = inject(RepairCycleUseCase);

	async execute(): Promise<readonly CycleRepair[]> {
		const repairs: CycleRepair[] = [];
		const trainings = (await this.repository.listTrainings()).filter((training) =>
			isActiveTraining(training),
		);

		for (const training of trainings) {
			for (const partial of await this.listPartialCyclesUseCase.execute(training.uuid)) {
				const repair = partial.canRepair ? await this.repairOne(partial.uuid) : undefined;

				if (undefined !== repair) {
					repairs.push(repair);
				}
			}
		}

		return repairs;
	}

	private async repairOne(cycleUuid: string): Promise<CycleRepair | undefined> {
		try {
			return await this.repairCycleUseCase.execute(cycleUuid);
		} catch (error) {
			console.error(`Could not repair the cycle \`${cycleUuid}\``, error);

			return undefined;
		}
	}
}
