import { Injectable, inject } from '@angular/core';
import type { SetTrainingGoalRequest, TrainingProgress } from '@chesspecker/api-definitions';

import { TrainingPolicy } from '@app/definition/training-policy.constant';
import { TrainingRow } from '@app/repository/definition/training-schema.interface';
import { LocalKeyRepository } from '@app/repository/local-key.repository';
import { AssertCatalogDownloadedUseCase } from '@app/use-case/assert-catalog-downloaded.use-case';
import { GetTrainingProgressUseCase } from '@app/use-case/get-training-progress.use-case';
import { LocalCycleUseCase } from '@app/use-case/local-cycle.use-case';
import { LocalTrainingUseCase } from '@app/use-case/local-training.use-case';
import { PartialCycle, RepairCycleUseCase } from '@app/use-case/repair-cycle.use-case';

@Injectable({
	providedIn: 'root',
})
export class TrainingEngineUseCase {
	private readonly trainings = inject(LocalTrainingUseCase);
	private readonly cycles = inject(LocalCycleUseCase);
	private readonly progress = inject(GetTrainingProgressUseCase);
	private readonly repair = inject(RepairCycleUseCase);
	private readonly keys = inject(LocalKeyRepository);
	private readonly catalog = inject(AssertCatalogDownloadedUseCase);

	async list(): Promise<readonly TrainingRow[]> {
		return this.trainings.list();
	}

	async getProgress(uuid: string): Promise<TrainingProgress> {
		return this.progress.execute(await this.training(uuid));
	}

	async start(): Promise<void> {
		await this.catalog.execute();
		await this.trainings.start();
	}

	async selectSet(uuid: string, size: number): Promise<number> {
		await this.catalog.execute();

		return this.cycles.selectSet(await this.training(uuid), size);
	}

	async setGoal(uuid: string, goal: SetTrainingGoalRequest): Promise<void> {
		await this.trainings.setGoal(await this.training(uuid), goal);
	}

	async startCycle(uuid: string): Promise<void> {
		await this.cycles.startCycle(await this.training(uuid));
	}

	async listPartialCycles(uuid: string): Promise<readonly PartialCycle[]> {
		return this.repair.listPartial(await this.training(uuid));
	}

	async repairCycle(cycleUuid: string): Promise<void> {
		await this.repair.execute(await this.keys.getCurrentKey('cycle', cycleUuid));
	}

	async finish(uuid: string): Promise<void> {
		const trainingUuid = await this.training(uuid);
		const progress = await this.progress.execute(trainingUuid);
		const completed = progress.cycles.filter(
			(cycle) => 0 < cycle.total && cycle.attempted === cycle.total,
		);

		if (completed.length < progress.cycles.length) {
			throw new Error('A cycle is still in progress');
		}

		if (completed.length < TrainingPolicy.minCycles) {
			throw new Error('The training has not run enough cycles yet');
		}

		await this.trainings.finish(
			trainingUuid,
			'finished',
			progress.suggestFinish ? 'plateau' : 'completed',
		);
	}

	async cancel(uuid: string): Promise<void> {
		const trainingUuid = await this.training(uuid);

		await this.cycles.abandonRunningCycle(trainingUuid);
		await this.trainings.finish(trainingUuid, 'cancelled', 'cancelled');
	}

	private training(uuid: string): Promise<string> {
		return this.keys.getCurrentKey('training', uuid);
	}
}
