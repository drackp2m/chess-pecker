import { TestBed } from '@angular/core/testing';
import type { SyncPartialCycle } from '@chesspecker/api-definitions';
import { describe, expect, it } from 'vitest';

import { TrainingCycleRow } from '@app/repository/definition/training-schema.interface';
import {
	TRAINING,
	configureTrainingDatabase,
	pass,
	seedTraining,
	training,
} from '@app/testing/training.harness';
import { DeclarePartialCyclesUseCase } from '@app/use-case/sync/declare-partial-cycles.use-case';

function partial(uuid: string, itemCount: number): SyncPartialCycle {
	return { uuid, trainingUuid: TRAINING, index: 1, itemCount, storedItems: 1 };
}

async function configure(cycles: readonly TrainingCycleRow[]) {
	const repository = configureTrainingDatabase();

	await seedTraining(repository, { trainings: [training()], cycles });

	return { repository, useCase: TestBed.inject(DeclarePartialCyclesUseCase) };
}

describe('DeclarePartialCyclesUseCase', () => {
	it('skips a cycle this device has never seen', async () => {
		const { repository, useCase } = await configure([]);

		await expect(useCase.execute([partial('cycle-9', 1000)])).resolves.toStrictEqual(0);
		await expect(repository.find('cycle', 'cycle-9')).resolves.toBeUndefined();
	});

	it('leaves the row alone when this device already expects at least as much', async () => {
		const { repository, useCase } = await configure([pass(1, { expectedItems: 1000 })]);

		await expect(useCase.execute([partial('cycle-1', 399)])).resolves.toStrictEqual(0);
		await expect(repository.find('cycle', 'cycle-1')).resolves.toMatchObject({
			expectedItems: 1000,
		});
	});

	it('writes the size the server says a cycle should have, over the smaller one here', async () => {
		const { repository, useCase } = await configure([pass(1, { expectedItems: 399 })]);

		await expect(useCase.execute([partial('cycle-1', 1000)])).resolves.toStrictEqual(1);
		await expect(repository.find('cycle', 'cycle-1')).resolves.toMatchObject({
			expectedItems: 1000,
		});
	});

	it('does not mark the row pending, because the number came from the server', async () => {
		const { repository, useCase } = await configure([pass(1, { expectedItems: 399 })]);

		await useCase.execute([partial('cycle-1', 1000)]);

		const stored = await repository.find('cycle', 'cycle-1');

		expect(stored?.pendingSince).toBeUndefined();
	});
});
